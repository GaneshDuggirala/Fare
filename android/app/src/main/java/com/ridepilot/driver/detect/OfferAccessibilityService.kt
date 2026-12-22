package com.ridepilot.driver.detect

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Source
import com.ridepilot.driver.store.ConfigStore
import com.ridepilot.driver.store.Health
import com.ridepilot.driver.store.OfferInbox

/**
 * Optional, opt-in screen reader for the three driver apps.
 *
 * Guarantees (enforced by a unit test that scans this source tree):
 *  - scoped by the OS to the supported driver packages (see res/xml/accessibility_service_config.xml)
 *  - reading only; the single action it can trigger is AcceptTapper's tap on the app's own "Accept"
 *    button, and only when the driver enabled auto-accept for that platform and the offer passes every rule
 *  - no gestures, no typing, no swipes; does nothing unless "Screen reading" is on inside RidePilot
 *  - skips password fields and invisible nodes; keeps no screenshots
 */
class OfferAccessibilityService : AccessibilityService() {
    private val handler = Handler(Looper.getMainLooper())
    private val pending = HashMap<String, Runnable>()
    private val lastHash = HashMap<String, Int>()
    private val lastAt = HashMap<String, Long>()

    private val retry = object : Runnable {
        override fun run() {
            if (!tryPendingTaps()) return
            handler.postDelayed(this, RETRY_MS)
        }
    }

    /** Taps Accept for any platform a notification asked for. Returns true while a request is still waiting. */
    private fun tryPendingTaps(): Boolean {
        val now = System.currentTimeMillis()
        var waiting = false
        for (p in Platform.values()) {
            val id = AutoAcceptGate.pendingId(p, now) ?: continue
            if (!ConfigStore.load(this).screenReading) continue
            waiting = true
            val roots = ArrayList<AccessibilityNodeInfo>()
            runCatching { windows }.getOrNull()?.forEach { w ->
                val r = w.root
                if (r != null && Platform.fromPackage(r.packageName?.toString()) == p) roots.add(r)
            }
            if (roots.isEmpty()) continue
            val min = ConfigStore.load(this).autoAccept[p] ?: continue
            if (runCatching { AcceptTapper.tapQualifying(this, roots, min, true) }.getOrDefault(false)) {
                AutoAcceptGate.complete(p, id, now)
                OfferInbox.appendAutoAccept(this, id, true, now)
                RidePilotEvents.emit("ridepilot:inbox")
                waiting = false
            }
        }
        return waiting
    }

    private fun kick() {
        handler.removeCallbacks(retry)
        handler.post(retry)
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        Health.setAccessibilityConnected(this, true)
        RidePilotEvents.emit("ridepilot:health")
    }

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        if (instance === this) instance = null
        Health.setAccessibilityConnected(this, false)
        RidePilotEvents.emit("ridepilot:health")
        return super.onUnbind(intent)
    }

    override fun onInterrupt() = Unit

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        if (pkg == packageName) return
        val cfg = ConfigStore.load(this)
        if (!cfg.screenReading) return
        // The pop-up over the home screen can report events under another app's package: with auto-accept on,
        // look for driver-app windows on every (throttled) event.
        if (cfg.autoAccept.isNotEmpty()) sweepWindows(cfg.autoAccept.keys)
        val platform = Platform.fromPackage(pkg) ?: return
        if (AutoAcceptGate.pendingId(platform, System.currentTimeMillis()) != null) kick()
        // Coalesce bursts of content-change events into one scan ~250 ms after the last one.
        pending.remove(pkg)?.let { handler.removeCallbacks(it) }
        val task = Runnable { pending.remove(pkg); scan(platform, pkg) }
        pending[pkg] = task
        handler.postDelayed(task, DEBOUNCE_MS)
    }

    private var lastSweep = 0L

    private fun sweepWindows(platforms: Set<Platform>) {
        val now = System.currentTimeMillis()
        if (now - lastSweep < SWEEP_MS) return
        lastSweep = now
        val found = HashMap<String, Platform>()
        runCatching { windows }.getOrNull()?.forEach { w ->
            val name = w.root?.packageName?.toString() ?: return@forEach
            val p = Platform.fromPackage(name) ?: return@forEach
            if (p in platforms) found[name] = p
        }
        found.forEach { (name, p) -> scan(p, name) }
    }

    private fun scan(platform: Platform, pkg: String) {
        try {
            val fragments = ArrayList<String>()
            val roots = ArrayList<AccessibilityNodeInfo>()
            runCatching { windows }.getOrNull()?.forEach { w ->
                val r = w.root
                if (r != null && r.packageName?.toString() == pkg) roots.add(r)
            }
            if (roots.isEmpty()) rootInActiveWindow?.takeIf { it.packageName?.toString() == pkg }?.let { roots.add(it) }
            if (roots.isEmpty()) return
            val budget = intArrayOf(NODE_BUDGET)
            roots.forEach { collect(it, fragments, 0, budget) }
            if (fragments.isEmpty()) return

            val now = System.currentTimeMillis()
            // Auto-accept: tap this screen's Accept button(s) whose own fare meets the minimum. Done before the
            // "same screen" check so a card that did not change is still tapped on the next attempt.
            var tapped = false
            val min = ConfigStore.load(this).autoAccept[platform]
            if (min != null && AutoAcceptGate.canTapScreen(platform, now)) {
                tapped = runCatching { AcceptTapper.tapQualifying(this, roots, min, false) }.getOrDefault(false)
                if (tapped) AutoAcceptGate.complete(platform, "screen-$now", now)
            }

            val hash = fragments.hashCode()
            if (!tapped && lastHash[pkg] == hash && now - (lastAt[pkg] ?: 0) < SAME_SCREEN_MS) return
            lastHash[pkg] = hash
            lastAt[pkg] = now
            OfferPipeline.handle(this, platform, Source.ACCESSIBILITY, fragments, now, autoTapped = tapped)
        } catch (t: Throwable) {
            Health.noteError(this, "screen: ${t.javaClass.simpleName} ${t.message}")
        }
    }

    private fun collect(node: AccessibilityNodeInfo, out: MutableList<String>, depth: Int, budget: IntArray) {
        if (depth > MAX_DEPTH || budget[0] <= 0) return
        budget[0]--
        if (!node.isVisibleToUser || node.isPassword) return
        node.text?.toString()?.takeIf { it.isNotBlank() }?.let { out.add(it) }
            ?: node.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let { out.add(it) }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            collect(child, out, depth + 1, budget)
        }
    }

    companion object {
        @Volatile private var instance: OfferAccessibilityService? = null
        private const val RETRY_MS = 250L
        private const val SWEEP_MS = 350L

        /** Called when a notification asked for an Accept tap: act at once, don't wait for a screen event. */
        fun wake() { instance?.let { s -> s.handler.post { s.kick() } } }

        private const val DEBOUNCE_MS = 250L
        private const val SAME_SCREEN_MS = 1500L
        private const val MAX_DEPTH = 24
        private const val NODE_BUDGET = 700
    }
}
