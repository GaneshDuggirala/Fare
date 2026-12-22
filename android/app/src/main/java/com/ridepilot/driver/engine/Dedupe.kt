package com.ridepilot.driver.engine

/**
 * Driver apps re-render the same offer many times (countdown ticks, progressive rendering, a
 * notification followed by the on-screen card). This decides whether a freshly parsed offer is
 * a brand new ride, an enrichment of the one we already have, or noise.
 */
object Dedupe {
    /** Two sightings within this window with compatible numbers are the same ride. */
    const val WINDOW_MS = 60_000L

    sealed class Result {
        object Duplicate : Result()
        data class Same(val merged: Offer) : Result()
        object New : Result()
    }

    private fun conflict(a: Double?, b: Double?, tolerance: Double = 0.05): Boolean =
        a != null && b != null && Math.abs(a - b) > tolerance

    fun reconcile(last: Offer?, lastWithdrawn: Boolean, incoming: Offer): Result {
        if (last == null || lastWithdrawn || last.platform != incoming.platform) return Result.New
        if (incoming.receivedAt - last.receivedAt > WINDOW_MS) return Result.New
        if (conflict(last.fare, incoming.fare, 0.5) ||
            conflict(last.pickupDistanceKm, incoming.pickupDistanceKm) ||
            conflict(last.tripDistanceKm, incoming.tripDistanceKm)
        ) return Result.New

        // Same ride: keep what we had, fill the gaps from the newer sighting.
        val merged = last.copy(
            fare = last.fare ?: incoming.fare,
            pickupLocation = last.pickupLocation ?: incoming.pickupLocation,
            destination = last.destination ?: incoming.destination,
            pickupDistanceKm = last.pickupDistanceKm ?: incoming.pickupDistanceKm,
            pickupEtaMin = last.pickupEtaMin ?: incoming.pickupEtaMin,
            tripDistanceKm = last.tripDistanceKm ?: incoming.tripDistanceKm,
            tripDurationMin = last.tripDurationMin ?: incoming.tripDurationMin,
            rideType = last.rideType ?: incoming.rideType,
            confidence = maxOf(last.confidence, incoming.confidence),
            rawText = last.rawText ?: incoming.rawText,
        )
        return if (merged == last) Result.Duplicate else Result.Same(merged)
    }
}
