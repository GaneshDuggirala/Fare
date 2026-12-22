package com.ridepilot.driver.alert

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.ridepilot.driver.MainActivity
import com.ridepilot.driver.R
import com.ridepilot.driver.engine.Evaluation
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Verdict
import com.ridepilot.driver.store.Config

/**
 * Alerts shown by RidePilot. They only ever *inform*: the buttons open the driver app or RidePilot.
 * Nothing here accepts, declines or taps anything in a ride platform.
 */
object Alerts {
    const val CH_GO = "offer_go"
    const val CH_REVIEW = "offer_review"
    const val CH_SKIP = "offer_skip"
    const val CH_TARGET = "daily_target"
    const val CH_INTEGRATION = "integration_status"

    private val ACCENT = Color.rgb(198, 244, 50)

    fun ensureChannels(ctx: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        fun ch(id: String, name: String, desc: String, importance: Int) {
            if (nm.getNotificationChannel(id) == null) {
                nm.createNotificationChannel(NotificationChannel(id, name, importance).apply {
                    description = desc
                    setShowBadge(false)
                    if (importance >= NotificationManager.IMPORTANCE_HIGH) enableVibration(true)
                })
            }
        }
        ch(CH_GO, "Qualifying offers", "Offers that meet all of your required and preferred rules", NotificationManager.IMPORTANCE_HIGH)
        ch(CH_REVIEW, "Offers to review", "Offers that need your judgement or are missing details", NotificationManager.IMPORTANCE_HIGH)
        ch(CH_SKIP, "Below-threshold offers", "Offers that fail a required rule (off by default)", NotificationManager.IMPORTANCE_LOW)
        ch(CH_TARGET, "Daily target", "Progress towards your daily earnings target", NotificationManager.IMPORTANCE_DEFAULT)
        ch(CH_INTEGRATION, "Integration status", "Warnings when RidePilot cannot see a platform", NotificationManager.IMPORTANCE_DEFAULT)
    }

    fun canPost(ctx: Context): Boolean = NotificationManagerCompat.from(ctx).areNotificationsEnabled()

    /** offerAlerts is the master switch; qualifying covers ACCEPTABLE + REVIEW; below-threshold covers REJECT. */
    fun shouldAlert(cfg: Config, verdict: Verdict, now: Long): Boolean {
        if (!cfg.offerAlerts || cfg.isMuted(now)) return false
        return when (verdict) {
            Verdict.ACCEPTABLE, Verdict.REVIEW -> cfg.qualifyingAlerts
            Verdict.REJECT -> cfg.belowThresholdAlerts
        }
    }

    fun notificationId(offerId: String) = 10_000 + (offerId.hashCode() and 0x3FFFFFF)

    private fun open(ctx: Context, link: String, code: Int): PendingIntent {
        val i = Intent(Intent.ACTION_VIEW, Uri.parse(link), ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun postOffer(ctx: Context, offer: Offer, eval: Evaluation, configured: Boolean, silentUpdate: Boolean) {
        if (!canPost(ctx)) return
        ensureChannels(ctx)
        val v = eval.verdict
        val channel = when (v) { Verdict.ACCEPTABLE -> CH_GO; Verdict.REVIEW -> CH_REVIEW; Verdict.REJECT -> CH_SKIP }
        val word = when (v) { Verdict.ACCEPTABLE -> "Acceptable"; Verdict.REVIEW -> "Review"; Verdict.REJECT -> "Reject" }
        val fare = offer.fare?.let { com.ridepilot.driver.engine.Evaluator.rupees(it) } ?: "Fare not visible"
        val title = "$fare · $word · ${offer.platform.displayName}"
        val body = if (!configured) "Finish setup in RidePilot to score offers with your rules." else eval.headline.ifBlank { "Open the offer for details." }
        val reasons = eval.results.filter { it.outcome != "pass" }.joinToString("\n") { "• ${it.message}" }
        val big = buildString {
            append(body)
            if (reasons.isNotEmpty()) append("\n").append(reasons)
            append("\nEstimates use your vehicle settings. Accept or reject inside ${offer.platform.displayName}.")
        }
        val link = "ridepilot://offer/${offer.id}"
        val b = NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(R.drawable.ic_stat_ridepilot)
            .setColor(ACCENT)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(big))
            .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
            .setPriority(if (v == Verdict.REJECT) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(silentUpdate)
            .setAutoCancel(true)
            .setTimeoutAfter(60_000)
            .setContentIntent(open(ctx, link, notificationId(offer.id)))
        val launch = (offer.platform.packages + installedFamily(ctx, offer.platform)).firstNotNullOfOrNull { ctx.packageManager.getLaunchIntentForPackage(it) }
        if (launch != null) {
            val pi = PendingIntent.getActivity(ctx, notificationId(offer.id) + 1, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            b.addAction(0, "Open ${offer.platform.displayName}", pi)
        }
        b.addAction(0, "Details", open(ctx, link, notificationId(offer.id) + 2))
        runCatching { NotificationManagerCompat.from(ctx).notify(notificationId(offer.id), b.build()) }
    }

    private fun installedFamily(ctx: Context, p: Platform): List<String> =
        runCatching { ctx.packageManager.getInstalledApplications(0).map { it.packageName }.filter { Platform.fromPackage(it) == p } }.getOrDefault(emptyList())

    fun cancelOffer(ctx: Context, offerId: String) {
        runCatching { NotificationManagerCompat.from(ctx).cancel(notificationId(offerId)) }
    }

    /** Tells the driver RidePilot tapped Accept, so it is never a silent action. */
    fun notifyAutoAccepted(ctx: Context, offer: Offer) {
        val fare = offer.fare?.let { "₹" + it.toLong() } ?: "an offer"
        post(ctx, "integration_status", notificationId(offer.id) + 7, "Accept tapped on ${offer.platform.displayName}", "RidePilot tapped Accept for $fare because it met your rules. Confirm in the driver app.", "ridepilot://offer/${offer.id}")
    }

    /** Generic alert for the JS side (daily target, integration status, test). */
    fun post(ctx: Context, channel: String, id: Int, title: String, text: String, link: String) {
        if (!canPost(ctx)) return
        ensureChannels(ctx)
        val n: Notification = NotificationCompat.Builder(ctx, channel)
            .setSmallIcon(R.drawable.ic_stat_ridepilot)
            .setColor(ACCENT)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(open(ctx, link, id))
            .build()
        runCatching { NotificationManagerCompat.from(ctx).notify(id, n) }
    }
}
