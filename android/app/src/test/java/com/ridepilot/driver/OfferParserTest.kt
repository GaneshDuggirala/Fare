package com.ridepilot.driver

import com.ridepilot.driver.engine.Classification
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.OfferParser
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Source
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * IMPORTANT: these screens are SYNTHETIC. They are modelled on how the three driver apps are publicly
 * described (see docs/DETECTION.md) and on the shapes Android exposes (notification extras, accessibility
 * node text). They were not captured from live Rapido/Uber/Ola builds. Detection Lab exists so that real
 * captures can be added here as regression cases.
 */
class OfferParserTest {
    private fun parse(platform: Platform, source: Source, vararg frags: String): Classification =
        OfferParser.classify(platform, source, frags.toList(), 1_000L, id = "t")

    private fun offer(c: Classification): Offer {
        assertTrue("expected an offer but was $c", c is Classification.IsOffer)
        return (c as Classification.IsOffer).offer
    }

    private fun notOffer(c: Classification, reason: String? = null) {
        assertTrue("expected NotOffer but was $c", c is Classification.NotOffer)
        if (reason != null) assertEquals(reason, (c as Classification.NotOffer).reason)
    }

    /* ---------- the three platforms, the two ways text reaches us ---------- */

    @Test fun rapidoNotification_fullDetails() {
        val o = offer(parse(Platform.RAPIDO, Source.NOTIFICATION, "New ride request", "₹142 • Pickup 1.2 km • Drop 6.1 km • Bike"))
        assertEquals(142.0, o.fare!!, 0.001)
        assertEquals(1.2, o.pickupDistanceKm!!, 0.001)
        assertEquals(6.1, o.tripDistanceKm!!, 0.001)
        assertEquals("Bike", o.rideType)
        assertTrue(o.confidence >= 0.7)
    }

    @Test fun uberScreen_pickupEtaAndTripWithBracketedDistance() {
        val o = offer(
            parse(
                Platform.UBER, Source.ACCESSIBILITY,
                "UberX", "₹152.00", "7 min (2.1 km) away", "Trip: 22 min (9.8 km)", "Accept",
            ),
        )
        assertEquals(152.0, o.fare!!, 0.001)
        assertEquals(2.1, o.pickupDistanceKm!!, 0.001)
        assertEquals(7.0, o.pickupEtaMin!!, 0.001)
        assertEquals(9.8, o.tripDistanceKm!!, 0.001)
        assertEquals(22.0, o.tripDurationMin!!, 0.001)
        assertEquals("UberX", o.rideType)
    }

    @Test fun olaNotification_inlineLabelsAndAddresses() {
        val o = offer(
            parse(
                Platform.OLA, Source.NOTIFICATION,
                "New ride request", "Pickup: Kukatpally Housing Board (2.6 km) | Drop: Secunderabad Station | ₹188 | Auto",
            ),
        )
        assertEquals(188.0, o.fare!!, 0.001)
        assertEquals(2.6, o.pickupDistanceKm!!, 0.001)
        assertNull("trip distance was not shown, it must not be guessed", o.tripDistanceKm)
        assertEquals("Kukatpally Housing Board", o.pickupLocation)
        assertEquals("Secunderabad Station", o.destination)
        assertEquals("Auto", o.rideType)
    }

    @Test fun accessibilityCard_labelThenAddressThenValue() {
        val o = offer(
            parse(
                Platform.RAPIDO, Source.ACCESSIBILITY,
                "₹140", "Pickup", "Madhapur Metro Station, Hyderabad", "1.2 km", "Drop", "Kondapur", "6.1 km", "Accept",
            ),
        )
        assertEquals(140.0, o.fare!!, 0.001)
        assertEquals(1.2, o.pickupDistanceKm!!, 0.001)
        assertEquals(6.1, o.tripDistanceKm!!, 0.001)
        assertEquals("Madhapur Metro Station, Hyderabad", o.pickupLocation)
        assertEquals("Kondapur", o.destination)
    }

    /* ---------- surfaces that must NEVER become offers ---------- */

    @Test fun earningsDashboardIsNotAnOffer() {
        notOffer(parse(Platform.RAPIDO, Source.ACCESSIBILITY, "Today's earnings", "₹1,240", "Weekly goal ₹8,000", "You are online"))
    }

    @Test fun tripInProgressIsNotAnOffer() {
        notOffer(parse(Platform.UBER, Source.ACCESSIBILITY, "Reached pickup", "Start ride", "₹120", "Customer: Ravi"), "trip in progress")
    }

    @Test fun completedTripSummaryIsNotAnOffer() {
        notOffer(parse(Platform.OLA, Source.NOTIFICATION, "Trip completed", "Collect cash ₹212 from rider"))
    }

    @Test fun termsAcceptButtonIsNotAnOffer() {
        notOffer(parse(Platform.RAPIDO, Source.ACCESSIBILITY, "Terms and conditions", "Accept"), "no fare")
    }

    @Test fun promoWithAmountIsNotAnOffer() {
        notOffer(parse(Platform.UBER, Source.NOTIFICATION, "Earn a ₹500 bonus", "Complete 10 trips this week"))
    }

    @Test fun idleOnlineBannerIsNotAnOffer() {
        notOffer(parse(Platform.RAPIDO, Source.NOTIFICATION, "You are online", "Looking for rides near you"))
    }

    @Test fun emptyInputIsNotAnOffer() {
        notOffer(parse(Platform.OLA, Source.NOTIFICATION, "", "  "), "empty")
    }

    /* ---------- withdrawal ---------- */

    @Test fun expiredAndCancelledRequestsAreWithdrawals() {
        assertTrue(parse(Platform.RAPIDO, Source.NOTIFICATION, "Ride request expired") is Classification.Withdrawn)
        assertTrue(parse(Platform.UBER, Source.NOTIFICATION, "Trip cancelled by rider") is Classification.Withdrawn)
        assertTrue(parse(Platform.OLA, Source.NOTIFICATION, "You missed a ride request") is Classification.Withdrawn)
    }

    /* ---------- the offer-over-dashboard edge case ---------- */

    @Test fun offerOverlayOnTopOfEarningsDashboardPicksTheOfferFare() {
        val o = offer(
            parse(
                Platform.RAPIDO, Source.ACCESSIBILITY,
                "Today's earnings", "₹1,240", "Online", "New ride request", "₹95", "Pickup", "0.8 km", "Drop", "4.2 km", "Accept", "Decline",
            ),
        )
        assertEquals("must not use the dashboard total", 95.0, o.fare!!, 0.001)
        assertEquals(0.8, o.pickupDistanceKm!!, 0.001)
        assertEquals(4.2, o.tripDistanceKm!!, 0.001)
    }

    /* ---------- fare ambiguity ---------- */

    @Test fun bonusIsNotPartOfTheFare() {
        val o = offer(parse(Platform.RAPIDO, Source.NOTIFICATION, "New ride request", "₹80 + ₹20 bonus • Pickup 1 km • Drop 5 km"))
        assertEquals(80.0, o.fare!!, 0.001)
    }

    @Test fun fareRangeUsesTheLowerBound() {
        val o = offer(parse(Platform.UBER, Source.NOTIFICATION, "Trip request", "₹120 - ₹140 • Pickup 1 km • Drop 5 km"))
        assertEquals(120.0, o.fare!!, 0.001)
    }

    @Test fun perKmRateIsNotTheFare() {
        val o = offer(parse(Platform.UBER, Source.NOTIFICATION, "Trip request", "₹12/km • ₹96 • Pickup 1 km • Drop 8 km"))
        assertEquals(96.0, o.fare!!, 0.001)
    }

    @Test fun rsAndInrAndSuffixFormsAreUnderstood() {
        assertEquals(85.0, offer(parse(Platform.OLA, Source.NOTIFICATION, "New ride request", "Rs. 85 • Pickup 1 km • Drop 3 km")).fare!!, 0.001)
        assertEquals(1250.5, offer(parse(Platform.OLA, Source.NOTIFICATION, "New ride request", "INR 1,250.50 • Pickup 1 km • Drop 30 km")).fare!!, 0.001)
        assertEquals(90.0, offer(parse(Platform.OLA, Source.NOTIFICATION, "New ride request", "90 Rs • Pickup 1 km • Drop 3 km")).fare!!, 0.001)
    }

    @Test fun nonLatinDigitsAreNormalised() {
        val o = offer(parse(Platform.RAPIDO, Source.NOTIFICATION, "New ride request", "₹१४२ • Pickup १.२ km • Drop ६ km"))
        assertEquals(142.0, o.fare!!, 0.001)
        assertEquals(1.2, o.pickupDistanceKm!!, 0.001)
    }

    /* ---------- units ---------- */

    @Test fun metresMilesAndHoursAreConverted() {
        val o = offer(parse(Platform.UBER, Source.NOTIFICATION, "Trip request", "₹300 • Pickup 800 m away • Trip 1 hr 5 min (20 km)"))
        assertEquals(0.8, o.pickupDistanceKm!!, 0.001)
        assertEquals(20.0, o.tripDistanceKm!!, 0.001)
        assertEquals(65.0, o.tripDurationMin!!, 0.001)
        val mi = offer(parse(Platform.UBER, Source.NOTIFICATION, "Trip request", "₹300 • Pickup 1 mi away • Trip 10 km"))
        assertEquals(1.609, mi.pickupDistanceKm!!, 0.01)
    }

    /* ---------- conservative behaviour ---------- */

    @Test fun unlabelledDistancesAreNeverGuessed() {
        val o = offer(parse(Platform.RAPIDO, Source.NOTIFICATION, "New ride request", "₹110 • 1.4 km • 5.2 km"))
        assertEquals(110.0, o.fare!!, 0.001)
        assertNull(o.pickupDistanceKm)
        assertNull(o.tripDistanceKm)
    }

    @Test fun requestWithNoDetailsStillSurfacesAsLowConfidenceOffer() {
        val o = offer(parse(Platform.RAPIDO, Source.NOTIFICATION, "New ride request", "Tap to view"))
        assertNull(o.fare)
        assertTrue(o.confidence < 0.3)
    }

    @Test fun rawTextOnlyKeptWhenAsked() {
        val keep = OfferParser.classify(Platform.RAPIDO, Source.NOTIFICATION, listOf("New ride request", "₹99 Pickup 1 km Drop 2 km"), 1L, "x", true)
        val drop = OfferParser.classify(Platform.RAPIDO, Source.NOTIFICATION, listOf("New ride request", "₹99 Pickup 1 km Drop 2 km"), 1L, "x", false)
        assertNotNull((keep as Classification.IsOffer).offer.rawText)
        assertNull((drop as Classification.IsOffer).offer.rawText)
    }

    @Test fun hugeInputIsBoundedAndFast() {
        val big = "lorem ipsum ₹5 ".repeat(50_000)
        val t0 = System.nanoTime()
        OfferParser.classify(Platform.UBER, Source.ACCESSIBILITY, listOf(big), 1L)
        assertTrue("parser took too long", (System.nanoTime() - t0) / 1_000_000 < 1500)
    }

    /* ---------- real Rapido Captain screens (from the driver's own phone, text transcribed from screenshots) ---------- */

    private val addr1 = "Suraram - Malla Reddy Narayana Multispeciality Hospital, 2/181, Venkatarama Colony, Suraram, 500055"
    private val addr2 = "Suraram - Primark DeStature, Bachupally-Kompally Main Road, Sundar Rao Nagar, Bahadurpally"

    @Test fun rapidoInAppOrdersScreen_isReadAndFareIsFound() {
        val o = offer(parse(Platform.RAPIDO, Source.ACCESSIBILITY,
            "1 Order", "ON", "Go To", "Stay In", "₹36", "Bike Boost", "₹36", "0.5 km", addr1, "3.1 km", "(8 mins)", addr2, "Accept", "Home", "Orders"))
        assertEquals(36.0, o.fare!!, 0.001)
    }

    @Test fun rapidoFloatingOverlayOnHomeScreen_isRead() {
        val o = offer(parse(Platform.RAPIDO, Source.ACCESSIBILITY,
            "Bike Boost", "₹36", "0.5 km", addr1, "3.1 km", "(8 mins)", addr2, "Accept", "See 1 more orders"))
        assertEquals(36.0, o.fare!!, 0.001)
    }

    @Test fun rapidoOverlayWithOnlyFareAndAccept_stillReadable() {
        val o = offer(parse(Platform.RAPIDO, Source.ACCESSIBILITY, "Bike Boost", "₹36", "1.0 km", "2.0 km", "Accept"))
        assertEquals(36.0, o.fare!!, 0.001)
    }
}
