package com.ridepilot.driver.detect

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextView
import com.ridepilot.driver.alert.Alerts
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Source
import com.ridepilot.driver.store.Health

/**
 * Observes notifications posted by the supported driver apps only (all other packages are dropped on
 * the first line of [onNotificationPosted] and never read). Read-only: it never calls
 * cancelNotification, never fires a PendingIntent and never touches the driver apps' actions.
 */
class OfferNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        Health.setListenerConnected(this, true)
        RidePilotEvents.emit("ridepilot:health")
        // Offers posted a moment before we (re)connected are still on screen: pick them up.
        runCatching {
            val now = System.currentTimeMillis()
            activeNotifications?.forEach { if (now - it.postTime < RECENT_MS) process(it) }
        }.onFailure { Health.noteError(this, "activeNotifications: ${it.message}") }
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        Health.setListenerConnected(this, false)
        RidePilotEvents.emit("ridepilot:health")
        // The system can drop listeners (OEM task killers). Ask to be bound again.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            runCatching { requestRebind(ComponentName(this, OfferNotificationListener::class.java)) }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        process(sbn)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        val s = sbn ?: return
        val platform = Platform.fromPackage(s.packageName) ?: return
        // The platform removed its own notification (accepted / declined / expired): drop our stale alert too.
        if (Health.lastNotificationKey(this, platform) == s.key) {
            Health.lastOffer(this, platform)?.let { Alerts.cancelOffer(this, it.id) }
        }
    }

    private fun process(sbn: StatusBarNotification) {
        val platform = Platform.fromPackage(sbn.packageName) ?: return
        try {
            val fragments = extractText(this, sbn.notification)
            if (fragments.isEmpty()) return
            OfferPipeline.handle(this, platform, Source.NOTIFICATION, fragments, System.currentTimeMillis(), sbn.key)
        } catch (t: Throwable) {
            Health.noteError(this, "notification: ${t.javaClass.simpleName} ${t.message}")
        }
    }

    companion object {
        private const val RECENT_MS = 45_000L

        fun extractText(ctx: Context, n: Notification): List<String> {
            val out = ArrayList<String>()
            fun add(cs: CharSequence?) { cs?.toString()?.takeIf { it.isNotBlank() }?.let { out.add(it) } }
            val e: Bundle = n.extras
            add(n.tickerText)
            add(e.getCharSequence(Notification.EXTRA_TITLE))
            add(e.getCharSequence(Notification.EXTRA_TITLE_BIG))
            add(e.getCharSequence(Notification.EXTRA_TEXT))
            add(e.getCharSequence(Notification.EXTRA_BIG_TEXT))
            add(e.getCharSequence(Notification.EXTRA_SUB_TEXT))
            add(e.getCharSequence(Notification.EXTRA_SUMMARY_TEXT))
            add(e.getCharSequence(Notification.EXTRA_INFO_TEXT))
            e.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { add(it) }
            @Suppress("DEPRECATION")
            e.getParcelableArray(Notification.EXTRA_MESSAGES)?.forEach { p -> (p as? Bundle)?.let { add(it.getCharSequence("text")) } }
            // Action button labels ("Accept" / "Decline") are a strong offer signal.
            n.actions?.forEach { add(it.title) }

            // Custom RemoteViews notifications keep their text outside `extras`. Best effort, read-only.
            if (out.none { s -> s.any(Char::isDigit) }) {
                @Suppress("DEPRECATION")
                val views = listOfNotNull(n.bigContentView, n.contentView, n.headsUpContentView)
                for (rv in views) {
                    val t = runCatching { textOf(ctx, rv) }.getOrDefault(emptyList())
                    if (t.isNotEmpty()) { out.addAll(t); break }
                }
            }
            return out
        }

        private fun textOf(ctx: Context, rv: RemoteViews): List<String> {
            val root = rv.apply(ctx, FrameLayout(ctx))
            val acc = ArrayList<String>()
            fun walk(v: View, depth: Int) {
                if (depth > 12 || acc.size > 80) return
                if (v is TextView) v.text?.toString()?.takeIf { it.isNotBlank() }?.let { acc.add(it) }
                else v.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let { acc.add(it) }
                if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i), depth + 1)
            }
            walk(root, 0)
            return acc
        }
    }
}
