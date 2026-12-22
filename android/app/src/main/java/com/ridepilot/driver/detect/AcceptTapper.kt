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

    private val AMOUNT = Regex("₹\\s?(\\d+(?:\\.\\d{1,2})?)")

    /** Pure: the fare shown among a card's texts: the first rupee amount that is not clearly a bonus/earnings line. */
    fun cardFare(texts: List<String>): Double? {
        for (t in texts) {
            if (Regex("(?i)(today|total|earning|bonus|incentive|wallet|balance|target|goal)").containsMatchIn(t)) continue
            val m = AMOUNT.find(t) ?: continue
            val v = m.groupValues[1].toDoubleOrNull() ?: continue
            if (v >= 5) return v
        }
        return null
    }

    /**
     * Taps every visible Accept button whose OWN card shows a fare >= [minFare] (the in-app list, the
     * floating pop-up over the home screen, several orders at once). With [trustedFare] (a notification
     * already showed a qualifying fare) a button whose card shows no fare is tapped too.
     * First a normal click; if the app exposes no clickable node, one tap at the button's centre.
     * Returns true if a tap was performed.
     */
    fun tapQualifying(service: AccessibilityService, roots: List<AccessibilityNodeInfo>, minFare: Double, trustedFare: Boolean): Boolean {
        var tapped = false
        for (root in roots) {
            val buttons = ArrayList<AccessibilityNodeInfo>()
            findAll(root, 0, intArrayOf(1500), buttons)
            for (node in buttons) {
                val fare = fareOfCard(node)
                if (fare == null && !trustedFare) continue
                if (fare != null && fare < minFare) continue
                if (press(service, node)) { tapped = true; break }
            }
            if (tapped) break
        }
        return tapped
    }

    private fun fareOfCard(button: AccessibilityNodeInfo): Double? {
        var up: AccessibilityNodeInfo? = button.parent
        var hops = 0
        while (up != null && hops < 7) {
            val acceptCount = intArrayOf(0)
            val texts = ArrayList<String>()
            gather(up, 0, intArrayOf(400), texts, acceptCount)
            if (acceptCount[0] > 1) return null // climbed past this card into a list of cards
            cardFare(texts)?.let { return it }
            up = up.parent
            hops++
        }
        return null
    }

    private fun gather(node: AccessibilityNodeInfo, depth: Int, budget: IntArray, out: MutableList<String>, accepts: IntArray) {
        if (depth > 12 || budget[0] <= 0) return
        budget[0]--
        val t = node.text?.toString() ?: node.contentDescription?.toString()
        if (!t.isNullOrBlank()) {
            if (isAcceptLabel(t)) accepts[0]++ else out.add(t)
        }
        for (i in 0 until node.childCount) node.getChild(i)?.let { gather(it, depth + 1, budget, out, accepts) }
    }

    private fun press(service: AccessibilityService, node: AccessibilityNodeInfo): Boolean {
        var target: AccessibilityNodeInfo? = node
        var hops = 0
        while (target != null && !target.isClickable && hops < 4) {
            target = target.parent
            hops++
        }
        if (target != null && target.isClickable && target.isEnabled && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true
        val r = Rect()
        node.getBoundsInScreen(r)
        if (r.isEmpty) return false
        val path = Path().apply { moveTo(r.exactCenterX(), r.exactCenterY()) }
        val g = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 60)).build()
        return service.dispatchGesture(g, null, null)
    }

    private fun findAll(node: AccessibilityNodeInfo, depth: Int, budget: IntArray, out: MutableList<AccessibilityNodeInfo>) {
        if (depth > 28 || budget[0] <= 0) return
        budget[0]--
        if (!node.isVisibleToUser) return
        if (node.isEnabled && (isAcceptLabel(node.text?.toString()) || isAcceptLabel(node.contentDescription?.toString()))) {
            out.add(node)
            return
        }
        for (i in 0 until node.childCount) node.getChild(i)?.let { findAll(it, depth + 1, budget, out) }
    }

}
