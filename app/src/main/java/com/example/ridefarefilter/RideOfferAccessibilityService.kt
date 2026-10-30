package com.example.ridefarefilter

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale
import java.util.regex.Pattern

class RideOfferAccessibilityService : AccessibilityService() {

    private var lastAlertKey: String = ""
    private var lastAlertAt: Long = 0L
    private var lastAutoAcceptAt: Long = 0L

    private val earningsKeywords = listOf(
        "total earnings",
        "total earning",
        "today's earnings",
        "todays earnings",
        "today earnings",
        "weekly earnings",
        "monthly earnings",
        "earnings summary",
        "earning summary",
        "my earnings",
        "earnings",
        "earning history"
    )

    private val rideKeywords = listOf(
        "accept",
        "pickup",
        "drop location",
        "drop-off",
        "ride request",
        "new ride",
        "new booking",
        "trip request",
        "distance",
        "minutes away",
        "km away",
        "ride fare",
        "customer"
    )

    private val acceptLabels = setOf(
        "accept",
        "accept ride",
        "accept trip",
        "accept request",
        "accept booking",
        "take ride"
    )

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        val packageName = event.packageName?.toString().orEmpty()

        // Ignore this app's own screen.
        if (packageName == this.packageName) return

        // This version intentionally processes Rapido only.
        if (!packageName.lowercase(Locale.ROOT).contains("rapido")) {
            return
        }

        // Obtain the active window once and reuse it.
        val root = rootInActiveWindow ?: return

        try {
            val textBuilder = StringBuilder()

            // Collect text from the accessibility event.
            event.text?.forEach { item ->
                textBuilder.append(item).append(' ')
            }

            // Collect all readable text from the active window.
            collectText(root, textBuilder, 0)

            val screenText = textBuilder.toString()
            val normalizedText = screenText.lowercase(Locale.ROOT)

            if (normalizedText.isBlank()) return

            /*
             * IMPORTANT:
             * Never process amounts from an earnings/dashboard screen.
             *
             * This check happens BEFORE extracting any fare.
             */
            if (isEarningsScreen(normalizedText)) {
                return
            }

            // Only continue if the screen looks like a real ride offer.
            val hasRideContext = rideKeywords.any {
                normalizedText.contains(it)
            }

            // A visible, enabled Accept button is a stronger offer indicator.
            val hasAcceptButton = containsAcceptButton(root, 0)

            if (!hasRideContext && !hasAcceptButton) {
                return
            }

            // Extract the fare only after rejecting earnings screens.
            val fare = extractFare(screenText) ?: return

            val prefs = getSharedPreferences(
                "ride_filter",
                MODE_PRIVATE
            )

            val minFare = prefs.getInt("minimum_fare", 200)

            if (fare < minFare) return

            val autoAcceptEnabled = prefs.getBoolean(
                "auto_accept_enabled",
                false
            )

            val now = System.currentTimeMillis()
            val alertKey = "$packageName:$fare:${normalizedText.hashCode()}"

            // Prevent repeated processing of the same offer.
            if (alertKey == lastAlertKey &&
                now - lastAlertAt < 15_000L
            ) {
                return
            }

            if (now - lastAlertAt < 3_000L) {
                return
            }

            /*
             * Auto Accept is attempted only when enabled and a
             * clearly labelled Accept button is present.
             */
            if (autoAcceptEnabled &&
                hasAcceptButton &&
                now - lastAutoAcceptAt >= 15_000L
            ) {
                val clicked = clickAcceptButton(root, 0)

                if (clicked) {
                    lastAutoAcceptAt = now
                    lastAlertKey = alertKey
                    lastAlertAt = now

                    FareNotifications.show(
                        this,
                        "Rapido Auto Accept attempted",
                        "Detected fare: ₹$fare. An Accept button was tapped. " +
                            "Please verify in Rapido whether the ride was accepted."
                    )

                    return
                }
            }

            // Notify about a qualifying ride offer.
            lastAlertKey = alertKey
            lastAlertAt = now

            val message = if (autoAcceptEnabled) {
                "Detected ride fare: ₹$fare. " +
                    "No successful Accept-button tap was confirmed. " +
                    "Please check Rapido."
            } else {
                "Detected ride fare: ₹$fare " +
                    "(minimum ₹$minFare). Auto Accept is off."
            }

            FareNotifications.show(
                this,
                "Rapido ride offer detected",
                message
            )

        } finally {
            root.recycle()
        }
    }

    /**
     * Returns true for earnings/dashboard screens.
     * Their displayed amounts must never be treated as ride fares.
     */
    private fun isEarningsScreen(text: String): Boolean {
        return earningsKeywords.any { keyword ->
            text.contains(keyword)
        }
    }

    /**
     * Searches for a clearly labelled Accept button.
     */
    private fun containsAcceptButton(
        node: AccessibilityNodeInfo,
        depth: Int
    ): Boolean {
        if (depth > 18) return false

        val label = getNodeLabel(node)

        if (label in acceptLabels &&
            node.isEnabled &&
            node.isClickable
        ) {
            return true
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue

            val found = try {
                containsAcceptButton(child, depth + 1)
            } finally {
                child.recycle()
            }

            if (found) return true
        }

        return false
    }

    /**
     * Attempts a click only on a clearly labelled Accept control.
     */
    private fun clickAcceptButton(
        node: AccessibilityNodeInfo,
        depth: Int
    ): Boolean {
        if (depth > 18) return false

        val label = getNodeLabel(node)

        if (label in acceptLabels &&
            node.isEnabled &&
            node.isClickable
        ) {
            if (node.performAction(
                    AccessibilityNodeInfo.ACTION_CLICK
                )
            ) {
                return true
            }
        }

        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue

            val clicked = try {
                clickAcceptButton(child, depth + 1)
            } finally {
                child.recycle()
            }

            if (clicked) return true
        }

        return false
    }

    /**
     * Combines visible text and accessibility descriptions.
     */
    private fun getNodeLabel(
        node: AccessibilityNodeInfo
    ): String {
        return buildString {
            node.text?.toString()?.let {
                append(it).append(' ')
            }

            node.contentDescription?.toString()?.let {
                append(it)
            }
        }.trim().lowercase(Locale.ROOT)
    }

    /**
     * Collects readable text from the accessibility tree.
     */
    private fun collectText(
        node: AccessibilityNodeInfo,
        output: StringBuilder,
        depth: Int
    ) {
        if (depth > 18) return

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

    /**
     * Extracts an amount near ₹, INR, or Rs.
     */
    private fun extractFare(raw: String): Int? {
        val text = raw.replace(",", "")

        val patterns = listOf(
            Pattern.compile(
                "(?:₹|\\bINR\\b|\\bRs\\.?\\s*)\\s*(\\d{2,5})(?:\\.\\d{1,2})?",
                Pattern.CASE_INSENSITIVE
            ),
            Pattern.compile(
                "(\\d{2,5})(?:\\.\\d{1,2})?\\s*(?:₹|\\bINR\\b|\\bRs\\.?\\b)",
                Pattern.CASE_INSENSITIVE
            )
        )

        for (pattern in patterns) {
            val matcher = pattern.matcher(text)

            while (matcher.find()) {
                val amount = matcher.group(1)
                    ?.toIntOrNull()
                    ?: continue

                if (amount in 1..100000) {
                    return amount
                }
            }
        }

        return null
    }

    override fun onInterrupt() {
        // No action required.
    }
}
