package com.example.ridefarefilter

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale
import java.util.regex.Pattern

class RideOfferAccessibilityService : AccessibilityService() {

    private var lastAlertKey = ""
    private var lastAlertAt = 0L

    private var lastAutoActionAt = 0L
    private var lastAutoActionKey = ""

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        val pkg = event.packageName?.toString().orEmpty()

        if (pkg.isBlank() || pkg == packageName) return

        val app = identifyApp(pkg) ?: return

        val prefs = getSharedPreferences("ride_filter", MODE_PRIVATE)

        if (!prefs.getBoolean("${app.key}_enabled", true)) return

        val root = rootInActiveWindow
        val screen = StringBuilder()

        event.text?.forEach {
            screen.append(it).append(' ')
        }

        event.contentDescription?.toString()?.let {
            screen.append(it).append(' ')
        }

        if (root != null) {
            collectText(root, screen, 0)
        }

        val fullText = screen.toString()
        val fare = extractFare(fullText)

        if (fare == null) {
            root?.recycle()
            return
        }

        val minimum = prefs.getInt("minimum_fare", 200)

        if (fare < minimum) {
            root?.recycle()
            return
        }

        val normalized = fullText
            .lowercase(Locale.ROOT)
            .replace(Regex("\\s+"), " ")
            .trim()

        val offerKey = "$pkg:$fare:${normalized.hashCode()}"
        val now = System.currentTimeMillis()

        // Avoid repeated notifications for the same screen.
        if (
            offerKey != lastAlertKey ||
            now - lastAlertAt >= 20_000L
        ) {
            lastAlertKey = offerKey
            lastAlertAt = now

            FareNotifications.show(
                this,
                "${app.label} offer meets minimum",
                "Detected fare: ₹$fare (minimum ₹$minimum). " +
                    "Auto Accept: " +
                    if (
                        prefs.getBoolean("auto_accept_enabled", false)
                    ) "ON." else "OFF."
            )
        }

        // Experimental: only attempt a tap if Auto Accept is enabled.
        val autoOn = prefs.getBoolean("auto_accept_enabled", false)

        if (
            autoOn &&
            root != null &&
            now - lastAutoActionAt >= 8_000L &&
            offerKey != lastAutoActionKey
        ) {
            if (clickClearlyLabelledAccept(root)) {
                lastAutoActionAt = now
                lastAutoActionKey = offerKey

                FareNotifications.show(
                    this,
                    "${app.label}: Accept button tapped",
                    "An Accept button was tapped for a detected ₹$fare offer. " +
                        "Check the driver app to confirm whether the ride was accepted."
                )
            }
        }

        root?.recycle()
    }

    private data class DriverApp(
        val key: String,
        val label: String
    )

    private fun identifyApp(pkg: String): DriverApp? {
        val name = pkg.lowercase(Locale.ROOT)

        return when {
            name.contains("rapido") ->
                DriverApp("rapido", "Rapido Captain")

            name.contains("uber") ->
                DriverApp("uber", "Uber Driver")

            name.contains("oladriver") ||
            name.contains("ola.driver") ||
            name.endsWith("olacabs.driver") ->
                DriverApp("ola", "Ola Driver")

            else -> null
        }
    }

    private fun collectText(
        node: AccessibilityNodeInfo,
        output: StringBuilder,
        depth: Int
    ) {
        if (depth > 20) return

        node.text?.toString()
            ?.takeIf { it.isNotBlank() }
            ?.let { output.append(it).append(' ') }

        node.contentDescription?.toString()
            ?.takeIf { it.isNotBlank() }
            ?.let { output.append(it).append(' ') }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue

            collectText(child, output, depth + 1)
            child.recycle()
        }
    }

    private fun clickClearlyLabelledAccept(
        node: AccessibilityNodeInfo
    ): Boolean {
        val label = listOfNotNull(
            node.text?.toString(),
            node.contentDescription?.toString()
        ).joinToString(" ").trim().lowercase(Locale.ROOT)

        val acceptLabel = label.matches(
            Regex(
                "(?:accept|accept ride|accept trip|accept request|" +
                "accept booking|take ride|confirm ride)"
            )
        )

        if (acceptLabel && node.isEnabled) {
            if (
                node.isClickable &&
                node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            ) {
                return true
            }

            var parent = node.parent
            var depth = 0

            while (parent != null && depth < 5) {
                val clicked =
                    parent.isEnabled &&
                    parent.isClickable &&
                    parent.performAction(
                        AccessibilityNodeInfo.ACTION_CLICK
                    )

                val next = parent.parent
                parent.recycle()

                if (clicked) return true

                parent = next
                depth++
            }
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue

            val clicked = clickClearlyLabelledAccept(child)
            child.recycle()

            if (clicked) return true
        }

        return false
    }

    private fun extractFare(raw: String): Int? {
        val text = raw
            .replace('\u00a0', ' ')
            .replace(",", "")

        val patterns = listOf(
            Pattern.compile(
                "(?:₹|\\bINR\\b|\\bRs\\.?\\s*)" +
                "\\s*(\\d{2,5})(?:\\.\\d{1,2})?",
                Pattern.CASE_INSENSITIVE
            ),
            Pattern.compile(
                "(\\d{2,5})(?:\\.\\d{1,2})?" +
                "\\s*(?:₹|\\bINR\\b|\\bRs\\.?)",
                Pattern.CASE_INSENSITIVE
            )
        )

        for (pattern in patterns) {
            val matcher = pattern.matcher(text)

            while (matcher.find()) {
                val amount = matcher.group(1)
                    ?.toDoubleOrNull()
                    ?.toInt()
                    ?: continue

                if (amount in 20..10000) {
                    return amount
                }
            }
        }

        return null
    }

    override fun onInterrupt() = Unit
}
