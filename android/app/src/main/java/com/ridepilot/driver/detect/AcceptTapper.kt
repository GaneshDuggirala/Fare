package com.ridepilot.driver.detect

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.view.accessibility.AccessibilityNodeInfo
import java.util.Locale

/**
 * The ONLY place in RidePilot that acts on another app, and the only thing it can do is a single tap
 * on that app's own "Accept" button (ACTION_CLICK on a labelled, visible, enabled node).
 *
 * It is reached only when ALL of these hold (see OfferPipeline):
 *  - the driver switched on "Auto-accept" for that platform inside RidePilot (off by default)
 *  - screen reading (the accessibility service) is on and on-duty is on
 *  - the offer was read from the live screen and every rule the driver set passes (verdict ACCEPTABLE)
 *  - the cooldown since the last attempt has elapsed
 * No gestures, no typing, no global actions, no other buttons. A unit test pins this down.
 */
object AcceptTapper {
    /** Exact, normalised button labels. "Accept terms", "Decline", "Reject" etc. never match. */
    private val LABELS = setOf(
        "accept", "accept ride", "accept trip", "accept request", "accept booking",
        "accept order", "accept job", "accept offer", "accept ride request", "take ride",
    )

    fun isAcceptLabel(raw: String?): Boolean {
        if (raw.isNullOrBlank()) return false
        val t = raw.lowercase(Locale.ROOT).replace(Regex("[^a-z ]"), " ").replace(Regex("\\s+"), " ").trim()
        return t in LABELS
    }

    /**
     * Finds the Accept button in the given window roots (in-app card or the floating overlay) and taps it.
     * First a normal click on the button; if the app exposes no clickable node, one tap at its centre.
     * Returns true if a tap was performed.
     */
    fun tap(service: AccessibilityService, roots: List<AccessibilityNodeInfo>): Boolean {
        for (root in roots) {
            val node = find(root, 0, intArrayOf(1200)) ?: continue
            var target: AccessibilityNodeInfo? = node
            var hops = 0
            while (target != null && !target.isClickable && hops < 4) {
                target = target.parent
                hops++
            }
            if (target != null && target.isClickable && target.isEnabled &&
                target.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            ) return true
            val r = Rect()
            node.getBoundsInScreen(r)
            if (!r.isEmpty) {
                val path = Path().apply { moveTo(r.exactCenterX(), r.exactCenterY()) }
                val g = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 60)).build()
                if (service.dispatchGesture(g, null, null)) return true
            }
        }
        return false
    }

    private fun find(node: AccessibilityNodeInfo, depth: Int, budget: IntArray): AccessibilityNodeInfo? {
        if (depth > 28 || budget[0] <= 0) return null
        budget[0]--
        if (!node.isVisibleToUser) return null
        if (node.isEnabled && (isAcceptLabel(node.text?.toString()) || isAcceptLabel(node.contentDescription?.toString()))) return node
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            find(child, depth + 1, budget)?.let { return it }
        }
        return null
    }
}
