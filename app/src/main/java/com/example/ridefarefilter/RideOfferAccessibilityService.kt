```kotlin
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

        val root = rootInActiveWindow ?: return

        try {
            val screen = StringBuilder()

            event.text?.forEach {
                screen.append(it).append(' ')
            }

            event.contentDescription?.toString()?.let {
                screen.append(it).append(' ')
            }

            collectText(root, screen, 0)

            val fullText = screen.toString()
            val normalized = fullText.lowercase(Locale.ROOT)

            // Ignore earnings and dashboard totals unless an actual
            // Accept button is visible on the screen.
            val earningsKeywords = listOf(
                "total earnings",
                "today's earnings",
                "todays earnings",
                "today earnings",
                "total earning",
                "weekly earnings",
                "monthly earnings",
                "earnings summary",
                "earning summary"
            )

            val isEarningsScreen =
                earningsKeywords.any { normalized.contains(it) }

            // A real offer must have a visible, clearly labelled
            // Accept button. Do not process dashboard amounts.
            if (!hasAcceptButton(root)) {
                return
            }

            // Extra protection for earnings/dashboard screens.
            // If earnings text is present, require ride-related context.
            if (isEarningsScreen && !hasRideOfferContext(normalized)) {
                return
            }

            val fare = extractFare(fullText) ?: return

            val minimum = prefs.getInt("minimum_fare", 200)

            if (fare < minimum) return

            val offerKey = "$pkg:$fare:${normalized.hashCode()}"
            val now = System.currentTimeMillis()

            if (
                offerKey != lastAlertKey ||
                now - lastAlertAt >= 20_000L
            ) {
                lastAlertKey = offerKey
                lastAlertAt = now

                FareNotifications.show(
                    this,
                    "${app.label} ride offer",
                    "Ride offer fare: ₹$fare. Minimum: ₹$minimum. " +
                        "Auto Accept: " +
                        if (
                            prefs.getBoolean("auto_accept_enabled", false)
                        ) "ON" else "OFF"
                )
            }

            val autoOn =
                prefs.getBoolean("auto_accept_enabled", false)

            if (
                autoOn &&
                now - lastAutoActionAt >= 8_000L &&
                offerKey != lastAutoActionKey
            ) {
                if (clickClearlyLabelledAccept(root)) {
                    lastAutoActionAt = now
                    lastAutoActionKey = offerKey

                    FareNotifications.show(
                        this,
                        "${app.label}: Accept tapped",
                        "Attempted to tap Accept for a ₹$fare offer. " +
                            "Check the driver app to confirm acceptance."
                    )
                }
            }
        } finally {
            root.recycle()
        }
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

            try {
                collectText(child, output, depth + 1)
            } finally {
                child.recycle()
            }
        }
    }

    // Only treat a screen as a ride offer if a visible Accept
    // control is present.
    private fun hasAcceptButton(
        node: AccessibilityNodeInfo,
        depth: Int = 0
    ): Boolean {
        if (depth > 20) return false

        val label = listOfNotNull(
            node.text?.toString(),
            node.contentDescription?.toString()
        ).joinToString(" ")
            .trim()
            .lowercase(Locale.ROOT)
            .replace(Regex("\\s+"), " ")

        val acceptedLabels = setOf(
            "accept",
            "accept ride",
            "accept trip",
            "accept request",
            "accept booking",
            "take ride",
            "confirm ride"
        )

        if (label in acceptedLabels && node.isEnabled) {
            return true
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue

            val found = try {
                hasAcceptButton(child, depth + 1)
            } finally {
                child.recycle()
            }

            if (found) return true
        }

        return false
    }

    private fun hasRideOfferContext(text: String): Boolean {
        val rideKeywords = listOf(
            "accept",
            "pickup",
            "drop",
            "trip",
            "ride request",
            "new booking",
            "distance",
            "minutes away",
            "km away"
        )

        return rideKeywords.any { text.contains(it) }
    }

    private fun clickClearlyLabelledAccept(
        node: AccessibilityNodeInfo,
        depth: Int = 0
    ): Boolean {
        if (depth > 20) return false

        val label = listOfNotNull(
            node.text?.toString(),
            node.contentDescription?.toString()
        ).joinToString(" ")
            .trim()
            .lowercase(Locale.ROOT)
            .replace(Regex("\\s+"), " ")

        val acceptedLabels = setOf(
            "accept",
            "accept ride",
            "accept trip",
            "accept request",
            "accept booking",
            "take ride",
            "confirm ride"
        )

        if (label in acceptedLabels && node.isEnabled) {
            if (
                node.isClickable &&
                node.performAction(
                    AccessibilityNodeInfo.ACTION_CLICK
                )
            ) {
                return true
            }

            var parent = node.parent
            var depthUp = 0

            while (parent != null && depthUp < 5) {
                val clicked =
                    parent.isEnabled &&
                    parent.isClickable &&
                    parent.performAction(
                        AccessibilityNodeInfo.ACTION_CLICK
                    )

                val next = parent.parent
                parent.recycle()

                if (clicked) {
                    next?.recycle()
                    return true
                }

                parent = next
                depthUp++
            }
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue

            val clicked = try {
                clickClearlyLabelledAccept(child, depth + 1)
            } finally {
                child.recycle()
            }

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
```
