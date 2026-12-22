package com.ridepilot.driver.engine

import org.json.JSONArray
import org.json.JSONObject

/** Supported ride platforms and the Android packages we are allowed to observe. */
enum class Platform(val id: String, val displayName: String, val packages: Set<String>) {
    RAPIDO("rapido", "Rapido", setOf("com.rapido.rider")),
    UBER("uber", "Uber", setOf("com.ubercab.driver")),
    OLA("ola", "Ola", setOf("com.olacabs.oladriver"));

    companion object {
        /**
         * Known package names first, then the same family of names (the driver apps ship under slightly
         * different ids across versions and regions). The riders' apps are never matched.
         */
        fun fromPackage(pkg: String?): Platform? {
            if (pkg == null) return null
            values().firstOrNull { pkg in it.packages }?.let { return it }
            val p = pkg.lowercase()
            if (listOf("passenger", "customer", "consumer", "rider.user", "ridecustomer").any { p.contains(it) }) return null
            return when {
                p.contains("rapido") -> RAPIDO
                p.contains("ubercab") && p.contains("driver") -> UBER
                p.contains("olacabs") && p.contains("driver") -> OLA
                else -> null
            }
        }
        fun fromId(id: String?): Platform? = values().firstOrNull { it.id == id }
        val allPackages: Set<String> = values().flatMap { it.packages }.toSet()
    }
}

enum class Source(val id: String) { NOTIFICATION("notification"), ACCESSIBILITY("accessibility"), SIMULATION("mock") }

/** Normalised offer. Mirrors `RideOffer` in src/domain/types.ts. Nullable = "the app did not show it". */
data class Offer(
    val id: String,
    val platform: Platform,
    val receivedAt: Long,
    val source: Source,
    val fare: Double?,
    val pickupLocation: String?,
    val destination: String?,
    val pickupDistanceKm: Double?,
    val pickupEtaMin: Double?,
    val tripDistanceKm: Double?,
    val tripDurationMin: Double?,
    val rideType: String?,
    val confidence: Double,
    val rawText: String? = null,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("platform", platform.id)
        put("receivedAt", receivedAt)
        put("source", source.id)
        put("fare", fare ?: JSONObject.NULL)
        put("pickupLocation", pickupLocation ?: JSONObject.NULL)
        put("destination", destination ?: JSONObject.NULL)
        put("pickupDistanceKm", pickupDistanceKm ?: JSONObject.NULL)
        put("pickupEtaMin", pickupEtaMin ?: JSONObject.NULL)
        put("tripDistanceKm", tripDistanceKm ?: JSONObject.NULL)
        put("tripDurationMin", tripDurationMin ?: JSONObject.NULL)
        put("rideType", rideType ?: JSONObject.NULL)
        put("confidence", confidence)
        put("rawText", rawText ?: JSONObject.NULL)
    }

    companion object {
        private fun JSONObject.dbl(k: String): Double? = if (isNull(k) || !has(k)) null else getDouble(k)
        private fun JSONObject.str(k: String): String? = if (isNull(k) || !has(k)) null else getString(k)

        fun fromJson(o: JSONObject): Offer? {
            val platform = Platform.fromId(o.optString("platform")) ?: return null
            return Offer(
                id = o.getString("id"),
                platform = platform,
                receivedAt = o.optLong("receivedAt"),
                source = Source.values().firstOrNull { it.id == o.optString("source") } ?: Source.NOTIFICATION,
                fare = o.dbl("fare"),
                pickupLocation = o.str("pickupLocation"),
                destination = o.str("destination"),
                pickupDistanceKm = o.dbl("pickupDistanceKm"),
                pickupEtaMin = o.dbl("pickupEtaMin"),
                tripDistanceKm = o.dbl("tripDistanceKm"),
                tripDurationMin = o.dbl("tripDurationMin"),
                rideType = o.str("rideType"),
                confidence = o.optDouble("confidence", 0.0),
                rawText = o.str("rawText"),
            )
        }
    }
}

/** Outcome of looking at one screen / notification. */
sealed class Classification {
    data class IsOffer(val offer: Offer) : Classification()
    /** The text is a ride that the platform withdrew, cancelled or expired. */
    data class Withdrawn(val reason: String) : Classification()
    /** Anything else: earnings pages, trip in progress, promos, idle "you are online" banners... */
    data class NotOffer(val reason: String) : Classification()
}

fun JSONArray.toList(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
