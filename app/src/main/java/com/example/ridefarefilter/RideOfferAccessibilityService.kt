package com.example.ridefarefilter

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale
import java.util.regex.Pattern

class RideOfferAccessibilityService : AccessibilityService() {
    private var lastAlertKey = ""
    private var lastAlertAt = 0L
    private var lastAutoAcceptAt = 0L

    private val earningsTerms = listOf("total earnings", "total earning", "today's earnings", "todays earnings", "today earnings", "weekly earnings", "monthly earnings", "earnings summary", "earning summary", "my earnings", "earning history")
    private val rideTerms = listOf("pickup", "drop location", "drop-off", "ride request", "new ride", "new booking", "trip request", "minutes away", "km away", "ride fare", "customer")
    private val acceptLabels = setOf("accept", "accept ride", "accept trip", "accept request", "accept booking", "take ride")

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg = event.packageName?.toString().orEmpty()
        if (pkg == packageName) return
        val p = getSharedPreferences("ride_filter", MODE_PRIVATE)
        val lowerPkg = pkg.lowercase(Locale.ROOT)
        val isRapido = lowerPkg.contains("rapido")
        val isUber = lowerPkg.contains("uber")
        val isOla = lowerPkg.contains("ola")
        if (!(isRapido && p.getBoolean("app_rapido_enabled", true)) &&
            !(isUber && p.getBoolean("app_uber_enabled", true)) &&
            !(isOla && p.getBoolean("app_ola_enabled", true))) return

        val root = rootInActiveWindow ?: return
        try {
            val builder = StringBuilder()
            event.text?.forEach { builder.append(it).append(' ') }
            collectText(root, builder, 0)
            val raw = builder.toString()
            val normalized = raw.lowercase(Locale.ROOT)
            if (normalized.isBlank()) return

            // Earnings/dashboard totals are never treated as ride offers.
            if (earningsTerms.any { normalized.contains(it) }) return

            val hasAccept = containsAccept(root, 0)
            val hasRideContext = rideTerms.any { normalized.contains(it) }
            if (!hasAccept && !hasRideContext) return

            val fare = extractFare(raw) ?: return
            val minimum = p.getInt("minimum_fare", 200)
            if (fare < minimum) return
            val now = System.currentTimeMillis()
            val key = "$pkg:$fare:${normalized.hashCode()}"
            if (key == lastAlertKey && now - lastAlertAt < 15_000L) return
            if (now - lastAlertAt < 3_000L) return

            val autoEnabled = isRapido && p.getBoolean("auto_accept_enabled", false)
            if (autoEnabled && hasAccept && now - lastAutoAcceptAt >= 15_000L && clickAccept(root, 0)) {
                lastAutoAcceptAt = now
                lastAlertKey = key
                lastAlertAt = now
                FareNotifications.show(this, "Ride Fare Filter", "Accept tap attempted for ₹$fare. Check the driver app to confirm the ride was accepted.")
                return
            }
            lastAlertKey = key
            lastAlertAt = now
            val appName = when { isRapido -> "Rapido"; isUber -> "Uber Driver"; else -> "Ola Driver" }
            FareNotifications.show(this, "$appName ride offer", "Detected fare: ₹$fare (minimum ₹$minimum). ${if (autoEnabled) "No Accept tap was confirmed." else "Review the offer in the driver app."}")
        } finally {
            root.recycle()
        }
    }

    private fun label(node: AccessibilityNodeInfo) = buildString {
        node.text?.toString()?.let { append(it).append(' ') }
        node.contentDescription?.toString()?.let { append(it) }
    }.trim().lowercase(Locale.ROOT)

    private fun containsAccept(node: AccessibilityNodeInfo, depth: Int): Boolean {
        if (depth > 18) return false
        if (label(node) in acceptLabels && node.isEnabled && node.isClickable) return true
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val found = try { containsAccept(child, depth + 1) } finally { child.recycle() }
            if (found) return true
        }
        return false
    }

    private fun clickAccept(node: AccessibilityNodeInfo, depth: Int): Boolean {
        if (depth > 18) return false
        if (label(node) in acceptLabels && node.isEnabled && node.isClickable && node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val clicked = try { clickAccept(child, depth + 1) } finally { child.recycle() }
            if (clicked) return true
        }
        return false
    }

    private fun collectText(node: AccessibilityNodeInfo, out: StringBuilder, depth: Int) {
        if (depth > 18) return
        node.text?.toString()?.takeIf { it.isNotBlank() }?.let { out.append(it).append(' ') }
        node.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let { out.append(it).append(' ') }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            try { collectText(child, out, depth + 1) } finally { child.recycle() }
        }
    }

    private fun extractFare(raw: String): Int? {
        val text = raw.replace(",", "")
        val patterns = listOf(
            Pattern.compile("(?:₹|\\bINR\\b|\\bRs\\.?\\s*)\\s*(\\d{2,5})(?:\\.\\d{1,2})?", Pattern.CASE_INSENSITIVE),
            Pattern.compile("(\\d{2,5})(?:\\.\\d{1,2})?\\s*(?:₹|\\bINR\\b|\\bRs\\.?\\b)", Pattern.CASE_INSENSITIVE)
        )
        for (pattern in patterns) {
            val m = pattern.matcher(text)
            while (m.find()) {
                val amount = m.group(1)?.toIntOrNull() ?: continue
                if (amount in 1..100000) return amount
            }
        }
        return null
    }
    override fun onInterrupt() = Unit
}
