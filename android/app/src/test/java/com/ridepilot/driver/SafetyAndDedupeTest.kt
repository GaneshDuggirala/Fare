package com.ridepilot.driver

import com.ridepilot.driver.engine.Dedupe
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Source
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class SafetyAndDedupeTest {
    private fun offer(fare: Double?, at: Long, pickup: Double? = null, trip: Double? = null, platform: Platform = Platform.RAPIDO) =
        Offer("id$at", platform, at, Source.NOTIFICATION, fare, null, null, pickup, null, trip, null, null, 0.5)

    /* ---------- dedupe ---------- */

    @Test fun identicalSightingIsDuplicate() {
        val a = offer(100.0, 0, 1.0, 5.0)
        assertTrue(Dedupe.reconcile(a, false, a.copy(id = "x", receivedAt = 3_000)) is Dedupe.Result.Duplicate)
    }

    @Test fun progressiveRenderingEnrichesTheSameOffer() {
        val first = offer(100.0, 0)
        val r = Dedupe.reconcile(first, false, offer(100.0, 2_000, 1.0, 5.0))
        assertTrue(r is Dedupe.Result.Same)
        val merged = (r as Dedupe.Result.Same).merged
        assertEquals(first.id, merged.id)
        assertEquals(5.0, merged.tripDistanceKm!!, 0.001)
    }

    @Test fun notificationWithoutFareThenScreenWithFareIsOneOffer() {
        val r = Dedupe.reconcile(offer(null, 0), false, offer(142.0, 4_000, 1.0, 6.0))
        assertEquals(142.0, (r as Dedupe.Result.Same).merged.fare!!, 0.001)
    }

    @Test fun differentFareIsANewRide() {
        assertTrue(Dedupe.reconcile(offer(100.0, 0), false, offer(130.0, 5_000)) is Dedupe.Result.New)
    }

    @Test fun conflictingDistanceIsANewRide() {
        assertTrue(Dedupe.reconcile(offer(100.0, 0, 1.0, 5.0), false, offer(100.0, 5_000, 1.0, 9.0)) is Dedupe.Result.New)
    }

    @Test fun sameOfferAfterTheWindowIsNew() {
        assertTrue(Dedupe.reconcile(offer(100.0, 0), false, offer(100.0, Dedupe.WINDOW_MS + 1)) is Dedupe.Result.New)
    }

    @Test fun afterWithdrawalTheSameFareIsNew() {
        assertTrue(Dedupe.reconcile(offer(100.0, 0), true, offer(100.0, 3_000)) is Dedupe.Result.New)
    }

    @Test fun platformsNeverMerge() {
        assertTrue(Dedupe.reconcile(offer(100.0, 0), false, offer(100.0, 3_000, platform = Platform.OLA)) is Dedupe.Result.New)
    }

    /* ---------- package scope ---------- */

    @Test fun onlyTheThreeDriverAppsAreRecognised() {
        assertEquals(Platform.RAPIDO, Platform.fromPackage("com.rapido.rider"))
        assertEquals(Platform.UBER, Platform.fromPackage("com.ubercab.driver"))
        assertEquals(Platform.OLA, Platform.fromPackage("com.olacabs.oladriver"))
        assertEquals(null, Platform.fromPackage("com.rapido.passenger")) // the rider app is not ours to read
        assertEquals(Platform.RAPIDO, Platform.fromPackage("com.rapido.captain"))   // other Captain app ids still match
        assertEquals(Platform.RAPIDO, Platform.fromPackage("in.rapido.rider"))
        assertEquals(null, Platform.fromPackage("com.rapido.customer"))
        assertEquals(null, Platform.fromPackage("com.ubercab"))                      // the rider Uber app
        assertEquals(null, Platform.fromPackage("com.whatsapp"))
        assertEquals(null, Platform.fromPackage(null))
    }

    @Test fun accessibilityServiceIgnoresOtherAppsInCodeAndCanTap() {
        val xml = projectFile("src/main/res/xml/accessibility_service_config.xml").readText()
        assertTrue("gestures are for AcceptTapper's single tap only", xml.contains("canPerformGestures=\"true\""))
        assertTrue(xml.contains("canRetrieveWindowContent=\"true\""))
        assertTrue(xml.contains("typeWindowsChanged"))
        val svc = projectFile("src/main/java/com/ridepilot/driver/detect/OfferAccessibilityService.kt").readText()
        // Every window that gets read is first matched to a supported driver app.
        assertTrue(svc.contains("Platform.fromPackage"))
        assertFalse("must not read other apps' windows", svc.contains("rootInActiveWindow?.let"))
    }

    /* ---------- the action guarantee: reading everywhere, one tap only in AcceptTapper ---------- */

    @Test fun onlyAcceptTapperActsOnAnotherApp() {
        val forbidden = listOf(
            "performAction", "dispatchGesture", "ACTION_CLICK", "ACTION_SET_TEXT", "GLOBAL_ACTION",
            "cancelNotification", "cancelAllNotifications", "snoozeNotification", "SYSTEM_ALERT_WINDOW", "TYPE_APPLICATION_OVERLAY",
            "sendBroadcast", "InputConnection",
        )
        val dir = projectFile("src/main/java/com/ridepilot/driver")
        val offenders = ArrayList<String>()
        dir.walkTopDown().filter { it.extension == "kt" && it.name != "AcceptTapper.kt" }.forEach { f ->
            f.readLines().forEachIndexed { i, line ->
                val code = line.substringBefore("//").trim()
                if (code.startsWith("*") || code.startsWith("/*")) return@forEachIndexed
                forbidden.filter { code.contains(it) }.forEach { offenders.add("${f.name}:${i + 1} uses $it") }
            }
        }
        assertTrue("only AcceptTapper may act on another app:\n" + offenders.joinToString("\n"), offenders.isEmpty())
    }

    @Test fun acceptTapperCanOnlyTapAccept() {
        val src = projectFile("src/main/java/com/ridepilot/driver/detect/AcceptTapper.kt").readLines()
            .map { it.substringBefore("//").trim() }.filter { !it.startsWith("*") && !it.startsWith("/*") }.joinToString("\n")
        listOf("ACTION_SET_TEXT", "GLOBAL_ACTION", "ACTION_SCROLL", "ACTION_LONG_CLICK").forEach {
            assertFalse("AcceptTapper must not use $it", src.contains(it))
        }
        assertEquals("exactly one performAction call", 1, Regex("performAction").findAll(src).count())
        assertEquals("exactly one gesture tap", 1, Regex("dispatchGesture").findAll(src).count())
        assertEquals("one stroke, no swipes", 1, Regex("addStroke").findAll(src).count())
    }

    @Test fun acceptLabelsMatchOnlyTheAcceptButton() {
        listOf("Accept", "ACCEPT", "Accept ride", "Accept Trip!", " accept  request ", "Take ride").forEach {
            assertTrue("should match: $it", com.ridepilot.driver.detect.AcceptTapper.isAcceptLabel(it))
        }
        listOf("Decline", "Reject", "Accept terms", "Accept terms & conditions", "I accept the privacy policy", "Not accepted", "Acceptance rate", "Ride accepted", "", null).forEach {
            assertFalse("should not match: $it", com.ridepilot.driver.detect.AcceptTapper.isAcceptLabel(it))
        }
    }

    @Test fun autoAcceptIsOffByDefaultAndPerPlatform() {
        assertTrue(com.ridepilot.driver.store.ConfigStore.parse(
            """{"calc":{"mileage":40,"fuelPrice":100,"maintenancePerKm":0.6},"platforms":{},"prefs":{}}""").autoAccept.isEmpty())
        val on = com.ridepilot.driver.store.ConfigStore.parse(
            """{"calc":{"mileage":40,"fuelPrice":100,"maintenancePerKm":0.6},"platforms":{},"prefs":{"autoAccept":{"rapido":true,"uber":false},"autoAcceptMinFare":{"rapido":30}}}""").autoAccept
        assertEquals(mapOf(Platform.RAPIDO to 30.0), on)
    }

    @Test fun notificationRequestsATapAndItCompletesOnce() {
        val g = com.ridepilot.driver.detect.AutoAcceptGate
        g.reset()
        assertEquals(null, g.pendingId(Platform.RAPIDO, 1_000))
        g.request(Platform.RAPIDO, "n1", 1_000)
        assertEquals("n1", g.pendingId(Platform.RAPIDO, 5_000))
        assertEquals(null, g.pendingId(Platform.RAPIDO, 30_000))      // expires, never taps a stale card
        g.request(Platform.RAPIDO, "n2", 40_000)
        g.complete(Platform.RAPIDO, "n2", 40_500)
        assertEquals(null, g.pendingId(Platform.RAPIDO, 41_000))      // done
        g.request(Platform.RAPIDO, "n3", 45_000)
        assertEquals(null, g.pendingId(Platform.RAPIDO, 45_100))      // cooldown after a tap
    }

    @Test fun cardFareReadsTheFareOnTheCardOnly() {
        val t = com.ridepilot.driver.detect.AcceptTapper
        assertEquals(36.0, t.cardFare(listOf("Bike Boost", "₹36", "0.5 km", "3.1 km")))
        assertEquals(36.0, t.cardFare(listOf("Today's earnings ₹1,240", "Bike Boost", "₹36")))
        assertEquals(null, t.cardFare(listOf("Bike Boost", "0.5 km", "Suraram")))
    }

    @Test fun autoAcceptGateAllowsOneAttemptPerOfferAndCoolsDown() {
        val g = com.ridepilot.driver.detect.AutoAcceptGate
        g.reset()
        assertTrue(g.allow(Platform.RAPIDO, "a", 100_000))
        assertFalse(g.allow(Platform.RAPIDO, "a", 100_100))      // too soon to retry
        assertTrue(g.allow(Platform.RAPIDO, "a", 100_600))       // first tap failed: retry
        g.result(Platform.RAPIDO, "a", true, 100_700)
        assertFalse(g.allow(Platform.RAPIDO, "a", 105_000))      // already tapped this ride
        assertFalse(g.allow(Platform.RAPIDO, "b", 104_000))      // cooldown after a success
        assertTrue(g.allow(Platform.RAPIDO, "b", 125_000))
        assertTrue(g.allow(Platform.UBER, "c", 110_000))         // per platform
    }

    @Test fun releaseManifestDeclaresNoInternet() {
        val manifest = projectFile("src/main/AndroidManifest.xml").readText().replace(Regex("<!--.*?-->", RegexOption.DOT_MATCHES_ALL), "")
        assertFalse(manifest.contains("android.permission.INTERNET"))
        assertTrue(projectFile("src/debug/AndroidManifest.xml").readText().contains("android.permission.INTERNET"))
    }

    private fun projectFile(path: String): File =
        listOf("", "app/", "android/app/").map { File(it + path) }.first { it.exists() }
}
