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

    override fun onServiceConnected() {
        super.onServiceConnected()
        Health.setAccessibilityConnected(this, true)
        RidePilotEvents.emit("ridepilot:health")
    }

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        Health.setAccessibilityConnected(this, false)
        RidePilotEvents.emit("ridepilot:health")
        return super.onUnbind(intent)
    }

    override fun onInterrupt() = Unit

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val pkg = event?.packageName?.toString() ?: return
        val platform = Platform.fromPackage(pkg) ?: return
        if (!ConfigStore.load(this).screenReading) return
        // Coalesce bursts of content-change events into one scan ~250 ms after the last one.
        pending.remove(pkg)?.let { handler.removeCallbacks(it) }
        val task = Runnable { pending.remove(pkg); scan(platform, pkg) }
        pending[pkg] = task
        handler.postDelayed(task, DEBOUNCE_MS)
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

            val hash = fragments.hashCode()
            val now = System.currentTimeMillis()
            if (lastHash[pkg] == hash && now - (lastAt[pkg] ?: 0) < SAME_SCREEN_MS) return
            lastHash[pkg] = hash
            lastAt[pkg] = now
            OfferPipeline.handle(this, platform, Source.ACCESSIBILITY, fragments, now, tapAccept = { AcceptTapper.tap(this, roots) })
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
        private const val DEBOUNCE_MS = 250L
        private const val SAME_SCREEN_MS = 1500L
        private const val MAX_DEPTH = 24
        private const val NODE_BUDGET = 700
    }
}
