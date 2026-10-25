package com.example.ridefarefilter

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale
import java.util.regex.Pattern

class RideOfferAccessibilityService : AccessibilityService() {
    private var lastAlertKey: String = ""
    private var lastAlertAt: Long = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val packageName = event.packageName?.toString().orEmpty()
        if (packageName == this.packageName) return

        // Restrict scanning to likely driver apps. Confirm package names on your own phone.
        val appLooksRelevant = listOf("uber", "ola", "rapido", "rapido").any {
            packageName.lowercase(Locale.ROOT).contains(it)
        }
        if (!appLooksRelevant) return

        val text = StringBuilder()
        event.text?.forEach { text.append(it).append(' ') }
        rootInActiveWindow?.let { root ->
            collectText(root, text, 0)
            root.recycle()
        }
        val screenText = text.toString()
        val fare = extractFare(screenText) ?: return
        val minFare = getSharedPreferences("ride_filter", MODE_PRIVATE).getInt("minimum_fare", 200)
        if (fare < minFare) return

        val key = "$packageName:$fare:${screenText.hashCode()}"
        val now = System.currentTimeMillis()
        if (key == lastAlertKey && now - lastAlertAt < 15_000) return
        if (now - lastAlertAt < 4_000) return
        lastAlertKey = key
        lastAlertAt = now

        FareNotifications.show(
            this,
            "Ride fare meets your minimum",
            "Detected fare: ₹$fare (minimum ₹$minFare). Check the offer yourself."
        )
    }

    private fun collectText(node: AccessibilityNodeInfo, output: StringBuilder, depth: Int) {
        if (depth > 18) return
        node.text?.toString()?.takeIf { it.isNotBlank() }?.let { output.append(it).append(' ') }
        node.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let { output.append(it).append(' ') }
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            collectText(child, output, depth + 1)
            child.recycle()
        }
    }

    private fun extractFare(raw: String): Int? {
        val text = raw.replace(',', ' ')
        // Conservative first pass: only match a number near ₹/Rs/Rs. to reduce false alerts.
        val patterns = listOf(
            Pattern.compile("(?:₹|\\bINR\\b|\\bRs\\.?\\s*)\\s*(\\d{2,5})(?:\\.\\d{1,2})?", Pattern.CASE_INSENSITIVE),
            Pattern.compile("(\\d{2,5})(?:\\.\\d{1,2})?\\s*(?:₹|\\bINR\\b|\\bRs\\.?\\b)", Pattern.CASE_INSENSITIVE)
        )
        for (pattern in patterns) {
            val matcher = pattern.matcher(text)
            while (matcher.find()) {
                val amount = matcher.group(1)?.toDoubleOrNull()?.toInt() ?: continue
                if (amount in 1..100000) return amount
            }
        }
        return null
    }

    override fun onInterrupt() = Unit
}
