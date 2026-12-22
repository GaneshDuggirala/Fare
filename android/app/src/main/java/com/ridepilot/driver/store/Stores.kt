package com.ridepilot.driver.store

import android.content.Context
import com.ridepilot.driver.engine.CalcConfig
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Rule
import com.ridepilot.driver.engine.rulesFromJson
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Everything is stored in the app's private storage. Nothing leaves the device. */

data class PlatformConfig(val enabled: Boolean, val rules: List<Rule>, val calc: CalcConfig)

data class Config(
    /** false until the JS side has synced settings at least once. */
    val configured: Boolean,
    val platforms: Map<Platform, PlatformConfig>,
    val offerAlerts: Boolean,
    val qualifyingAlerts: Boolean,
    val belowThresholdAlerts: Boolean,
    val mutedUntil: Long,
    val screenReading: Boolean,
    val detectionLab: Boolean,
    val haptics: Boolean,
    /** Platforms where the driver explicitly turned on auto-accept, with the minimum fare (price only). */
    val autoAccept: Map<Platform, Double> = emptyMap(),
) {
    fun isMuted(now: Long) = mutedUntil > now
}

object ConfigStore {
    private const val PREFS = "ridepilot_native"
    private const val KEY = "config_json"
    @Volatile private var cached: Pair<String, Config>? = null

    fun save(ctx: Context, json: String) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
        cached = null
    }

    fun load(ctx: Context): Config {
        val json = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        if (json == null) return unconfigured()
        cached?.let { if (it.first == json) return it.second }
        val parsed = try { parse(json) } catch (_: Exception) { unconfigured() }
        cached = json to parsed
        return parsed
    }

    private fun defaultCalc() = CalcConfig(40.0, 100.0, 0.6, 22.0, false, false, null)

    private fun unconfigured() = Config(
        configured = false,
        platforms = Platform.values().associateWith { PlatformConfig(true, emptyList(), defaultCalc()) },
        offerAlerts = true, qualifyingAlerts = true, belowThresholdAlerts = false, mutedUntil = 0,
        screenReading = false, detectionLab = false, haptics = true,
    )

    fun parse(json: String): Config {
        val o = JSONObject(json)
        val c = o.getJSONObject("calc")
        val comm = c.optJSONObject("commissionPct")
        val platforms = Platform.values().associateWith { p ->
            val po = o.getJSONObject("platforms").optJSONObject(p.id)
            val pct = if (comm == null || comm.isNull(p.id)) null else comm.getDouble(p.id)
            PlatformConfig(
                enabled = po?.optBoolean("enabled", true) ?: true,
                rules = rulesFromJson(po?.optJSONArray("rules")),
                calc = CalcConfig(
                    mileage = c.getDouble("mileage"),
                    fuelPrice = c.getDouble("fuelPrice"),
                    maintenancePerKm = c.getDouble("maintenancePerKm"),
                    assumedSpeedKmph = c.optDouble("assumedSpeedKmph", 22.0),
                    perKmTrip = c.optString("perKmBasis") == "trip",
                    earningsNet = c.optString("earningsBasis") == "net",
                    commissionPct = pct,
                ),
            )
        }
        val a = o.optJSONObject("alerts") ?: JSONObject()
        val pr = o.optJSONObject("prefs") ?: JSONObject()
        return Config(
            configured = true,
            platforms = platforms,
            offerAlerts = a.optBoolean("offerAlerts", true),
            qualifyingAlerts = a.optBoolean("qualifyingAlerts", true),
            belowThresholdAlerts = a.optBoolean("belowThresholdAlerts", false),
            mutedUntil = if (a.isNull("mutedUntil")) 0 else a.optLong("mutedUntil", 0),
            screenReading = pr.optBoolean("screenReading", false),
            detectionLab = pr.optBoolean("detectionLab", false),
            haptics = pr.optBoolean("haptics", true),
            autoAccept = Platform.values()
                .filter { pr.optJSONObject("autoAccept")?.optBoolean(it.id, false) == true }
                .associateWith { pr.optJSONObject("autoAcceptMinFare")?.optDouble(it.id, 0.0)?.takeIf { v -> !v.isNaN() } ?: 0.0 },
        )
    }
}

/** Offers detected natively, waiting for the JS side to import them. JSON-lines file. */
object OfferInbox {
    private const val FILE = "offer_inbox.jsonl"
    private const val MAX_LINES = 300
    private val lock = Any()

    private fun file(ctx: Context) = File(ctx.filesDir, FILE)

    fun appendOffer(ctx: Context, offer: Offer, verdict: String, headline: String) = append(
        ctx,
        JSONObject().put("type", "offer").put("offer", offer.toJson()).put("nativeVerdict", verdict).put("headline", headline),
    )

    fun appendWithdrawn(ctx: Context, offerId: String, at: Long) =
        append(ctx, JSONObject().put("type", "withdrawn").put("id", offerId).put("at", at))

    fun appendAutoAccept(ctx: Context, offerId: String, tapped: Boolean, at: Long) =
        append(ctx, JSONObject().put("type", "auto").put("id", offerId).put("tapped", tapped).put("at", at))

    private fun append(ctx: Context, line: JSONObject) = synchronized(lock) {
        val f = file(ctx)
        val existing = if (f.exists()) f.readLines().takeLast(MAX_LINES - 1) else emptyList()
        f.writeText((existing + line.toString()).joinToString("\n") + "\n")
    }

    /** Returns a JSON array string of pending entries and clears the inbox. */
    fun drain(ctx: Context): String = synchronized(lock) {
        val f = file(ctx)
        if (!f.exists()) return "[]"
        val arr = JSONArray()
        f.readLines().forEach { l -> if (l.isNotBlank()) runCatching { arr.put(JSONObject(l)) } }
        f.delete()
        arr.toString()
    }

    fun pendingCount(ctx: Context): Int = synchronized(lock) {
        val f = file(ctx)
        if (f.exists()) f.readLines().count { it.isNotBlank() } else 0
    }
}

/** Counters and timestamps behind the "integration health" screens. */
object Health {
    private const val PREFS = "ridepilot_health"
    private fun p(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun setListenerConnected(ctx: Context, connected: Boolean) {
        val e = p(ctx).edit().putBoolean("nls_connected", connected)
        e.putLong(if (connected) "nls_connected_at" else "nls_disconnected_at", System.currentTimeMillis())
        e.apply()
    }

    fun setAccessibilityConnected(ctx: Context, connected: Boolean) {
        val e = p(ctx).edit().putBoolean("a11y_connected", connected)
        e.putLong(if (connected) "a11y_connected_at" else "a11y_disconnected_at", System.currentTimeMillis())
        e.apply()
    }

    fun noteSeen(ctx: Context, platform: Platform, source: String, now: Long) {
        if (source == "mock") return // simulated offers must not look like real activity
        val key = if (source == "notification") "notifications" else "screens"
        val prefs = p(ctx)
        prefs.edit()
            .putLong("${platform.id}_last_seen", now)
            .putInt("${platform.id}_$key", prefs.getInt("${platform.id}_$key", 0) + 1)
            .apply()
    }

    fun noteIgnored(ctx: Context, platform: Platform, reason: String) {
        val prefs = p(ctx)
        prefs.edit()
            .putString("${platform.id}_ignore_reason", reason)
            .putInt("${platform.id}_ignored", prefs.getInt("${platform.id}_ignored", 0) + 1)
            .apply()
    }

    fun noteOffer(ctx: Context, offer: Offer, verdict: String, now: Long, notificationKey: String?) {
        val prefs = p(ctx)
        prefs.edit()
            .putLong("${offer.platform.id}_last_offer_at", now)
            .putString("${offer.platform.id}_last_offer", offer.toJson().put("nativeVerdict", verdict).toString())
            .putString("${offer.platform.id}_last_key", notificationKey)
            .putInt("${offer.platform.id}_offers", prefs.getInt("${offer.platform.id}_offers", 0) + if (offer.source.id == "mock") 0 else 1)
            .apply()
    }

    fun markWithdrawn(ctx: Context, platform: Platform) {
        p(ctx).edit().putBoolean("${platform.id}_last_withdrawn", true).apply()
    }

    fun clearWithdrawn(ctx: Context, platform: Platform) {
        p(ctx).edit().putBoolean("${platform.id}_last_withdrawn", false).apply()
    }

    fun lastOffer(ctx: Context, platform: Platform): Offer? =
        p(ctx).getString("${platform.id}_last_offer", null)?.let { runCatching { Offer.fromJson(JSONObject(it)) }.getOrNull() }

    fun lastOfferWithdrawn(ctx: Context, platform: Platform) = p(ctx).getBoolean("${platform.id}_last_withdrawn", false)

    fun lastNotificationKey(ctx: Context, platform: Platform): String? = p(ctx).getString("${platform.id}_last_key", null)

    fun noteError(ctx: Context, message: String) {
        p(ctx).edit().putString("last_error", message.take(300)).putLong("last_error_at", System.currentTimeMillis()).apply()
    }

    fun toJson(ctx: Context): JSONObject {
        val prefs = p(ctx)
        val root = JSONObject()
        root.put("listenerConnected", prefs.getBoolean("nls_connected", false))
        root.put("listenerConnectedAt", prefs.getLong("nls_connected_at", 0))
        root.put("listenerDisconnectedAt", prefs.getLong("nls_disconnected_at", 0))
        root.put("accessibilityConnected", prefs.getBoolean("a11y_connected", false))
        root.put("accessibilityConnectedAt", prefs.getLong("a11y_connected_at", 0))
        root.put("lastError", prefs.getString("last_error", null) ?: JSONObject.NULL)
        root.put("lastErrorAt", prefs.getLong("last_error_at", 0))
        root.put("inboxPending", OfferInbox.pendingCount(ctx))
        val platforms = JSONObject()
        Platform.values().forEach { pl ->
            val id = pl.id
            platforms.put(
                id,
                JSONObject()
                    .put("lastSeenAt", prefs.getLong("${id}_last_seen", 0))
                    .put("lastOfferAt", prefs.getLong("${id}_last_offer_at", 0))
                    .put("notificationsSeen", prefs.getInt("${id}_notifications", 0))
                    .put("screensSeen", prefs.getInt("${id}_screens", 0))
                    .put("offersParsed", prefs.getInt("${id}_offers", 0))
                    .put("ignored", prefs.getInt("${id}_ignored", 0))
                    .put("lastIgnoreReason", prefs.getString("${id}_ignore_reason", null) ?: JSONObject.NULL)
                    .put("lastOffer", prefs.getString("${id}_last_offer", null)?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject.NULL),
            )
        }
        root.put("platforms", platforms)
        return root
    }

    fun reset(ctx: Context) { p(ctx).edit().clear().apply() }
}

/**
 * Detection Lab. Only written when the driver turns it on. Holds the raw text of screens/notifications
 * that the parser rejected so a bad parse can be diagnosed. Local only, capped, expires after 24 h.
 */
object Captures {
    private const val FILE = "detection_lab.jsonl"
    private const val MAX = 60
    private const val TTL_MS = 24L * 60 * 60 * 1000
    private val lock = Any()

    fun add(ctx: Context, platform: Platform, source: String, reason: String, text: String, now: Long) = synchronized(lock) {
        val f = File(ctx.filesDir, FILE)
        val keep = if (f.exists()) f.readLines().filter { l ->
            runCatching { now - JSONObject(l).getLong("at") < TTL_MS }.getOrDefault(false)
        }.takeLast(MAX - 1) else emptyList()
        val line = JSONObject().put("at", now).put("platform", platform.id).put("source", source).put("reason", reason).put("text", text.take(2500))
        f.writeText((keep + line.toString()).joinToString("\n") + "\n")
    }

    fun list(ctx: Context): String = synchronized(lock) {
        val f = File(ctx.filesDir, FILE)
        val arr = JSONArray()
        if (f.exists()) f.readLines().forEach { l -> runCatching { arr.put(JSONObject(l)) } }
        arr.toString()
    }

    fun clear(ctx: Context) = synchronized(lock) { File(ctx.filesDir, FILE).delete(); Unit }
}
