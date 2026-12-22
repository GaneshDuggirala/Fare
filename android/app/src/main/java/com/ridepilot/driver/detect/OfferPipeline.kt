package com.ridepilot.driver.detect

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.ridepilot.driver.alert.Alerts
import com.ridepilot.driver.engine.Classification
import com.ridepilot.driver.engine.Dedupe
import com.ridepilot.driver.engine.Evaluator
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.OfferParser
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Source
import com.ridepilot.driver.store.Captures
import com.ridepilot.driver.store.ConfigStore
import com.ridepilot.driver.store.Health
import com.ridepilot.driver.store.OfferInbox

/** Native → JS signalling. Safe to call when React is not running. */
object RidePilotEvents {
    @Volatile var reactContext: ReactApplicationContext? = null

    fun emit(name: String, payload: String = "") {
        val ctx = reactContext ?: return
        runCatching { ctx.emitDeviceEvent(name, payload) }
    }
}

/**
 * Keeps auto-accept to one successful tap per ride: retries a failed tap a few times (the button may not be
 * rendered yet), never taps the same ride twice, and pauses after a success so a re-rendered card cannot be
 * tapped again.
 */
object AutoAcceptGate {
    private const val COOLDOWN_MS = 8_000L
    private const val RETRY_GAP_MS = 400L
    private const val MAX_ATTEMPTS = 6
    private class S(var id: String, var attempts: Int, var lastAttemptAt: Long, var done: Boolean)
    private val state = HashMap<Platform, S>()
    private val lastSuccessAt = HashMap<Platform, Long>()

    @Synchronized fun allow(platform: Platform, offerId: String, now: Long): Boolean {
        val s = state[platform]
        if (s != null && s.id == offerId) {
            if (s.done || s.attempts >= MAX_ATTEMPTS || now - s.lastAttemptAt < RETRY_GAP_MS) return false
            s.attempts++; s.lastAttemptAt = now
            return true
        }
        if (coolingDown(platform, now)) return false
        state[platform] = S(offerId, 1, now, false)
        return true
    }

    @Synchronized fun result(platform: Platform, offerId: String, tapped: Boolean, now: Long) {
        if (!tapped) return
        state[platform]?.takeIf { it.id == offerId }?.done = true
        lastSuccessAt[platform] = now
    }

    private fun coolingDown(platform: Platform, now: Long) = lastSuccessAt[platform]?.let { now - it < COOLDOWN_MS } ?: false

    private class Pending(val offerId: String, val until: Long)
    private val pending = HashMap<Platform, Pending>()
    private const val PENDING_MS = 20_000L

    /** A notification showed a qualifying offer: the accessibility service should tap Accept on the pop-up now. */
    @Synchronized fun request(platform: Platform, offerId: String, now: Long) {
        if (coolingDown(platform, now)) return
        if (pending[platform]?.offerId == offerId) return
        pending[platform] = Pending(offerId, now + PENDING_MS)
    }

    @Synchronized fun pendingId(platform: Platform, now: Long): String? =
        pending[platform]?.takeIf { it.until > now && !coolingDown(platform, now) }?.offerId

    @Synchronized fun complete(platform: Platform, offerId: String, now: Long) {
        pending.remove(platform)
        lastSuccessAt[platform] = now
        state[platform] = S(offerId, 1, now, true)
    }

    private val lastScreenTry = HashMap<Platform, Long>()

    /** Throttle for screen-driven taps: not while cooling down after a tap, and at most one try per 300 ms. */
    @Synchronized fun canTapScreen(platform: Platform, now: Long): Boolean {
        if (coolingDown(platform, now)) return false
        if (now - (lastScreenTry[platform] ?: 0L) < 300L) return false
        lastScreenTry[platform] = now
        return true
    }

    @Synchronized fun reset() { state.clear(); lastSuccessAt.clear(); pending.clear(); lastScreenTry.clear() }
}

enum class Outcome { DISABLED, NOT_OFFER, WITHDRAWN, NEW_OFFER, UPDATED_OFFER, DUPLICATE }

/**
 * The single path every detection source goes through:
 *   fragments of text -> classify/parse -> dedupe -> evaluate -> persist -> alert -> notify JS.
 */
object OfferPipeline {
    private val lock = Any()

    fun handle(
        ctx: Context,
        platform: Platform,
        source: Source,
        fragments: List<String>,
        now: Long = System.currentTimeMillis(),
        notificationKey: String? = null,
        /** True when the accessibility service has just tapped Accept on this screen (see AcceptTapper). */
        autoTapped: Boolean = false,
    ): Outcome = synchronized(lock) {
        val cfg = ConfigStore.load(ctx)
        val pcfg = cfg.platforms.getValue(platform)
        if (!pcfg.enabled) return Outcome.DISABLED
        if (source == Source.ACCESSIBILITY && !cfg.screenReading) return Outcome.DISABLED

        Health.noteSeen(ctx, platform, source.id, now)

        when (val c = OfferParser.classify(platform, source, fragments, now, keepRaw = cfg.detectionLab)) {
            is Classification.NotOffer -> {
                Health.noteIgnored(ctx, platform, c.reason)
                if (cfg.detectionLab && fragments.isNotEmpty()) {
                    Captures.add(ctx, platform, source.id, c.reason, OfferParser.lines(fragments).joinToString("\n"), now)
                }
                return Outcome.NOT_OFFER
            }
            is Classification.Withdrawn -> {
                val last = Health.lastOffer(ctx, platform)
                if (last != null && now - last.receivedAt < 5 * 60_000L && !Health.lastOfferWithdrawn(ctx, platform)) {
                    Health.markWithdrawn(ctx, platform)
                    OfferInbox.appendWithdrawn(ctx, last.id, now)
                    Alerts.cancelOffer(ctx, last.id)
                    RidePilotEvents.emit("ridepilot:inbox")
                }
                return Outcome.WITHDRAWN
            }
            is Classification.IsOffer -> {
                val last = Health.lastOffer(ctx, platform)
                val withdrawn = Health.lastOfferWithdrawn(ctx, platform)
                val offer: Offer
                val outcome: Outcome
                val reconcile = if (source == Source.SIMULATION) Dedupe.Result.New else Dedupe.reconcile(last, withdrawn, c.offer)
                when (reconcile) {
                    is Dedupe.Result.Duplicate -> { offer = last!!; outcome = Outcome.DUPLICATE }
                    is Dedupe.Result.Same -> { offer = reconcile.merged; outcome = Outcome.UPDATED_OFFER }
                    is Dedupe.Result.New -> { offer = c.offer; outcome = Outcome.NEW_OFFER }
                }
                val minFare = cfg.autoAccept[platform]
                val tapped: Boolean? = if (autoTapped && source == Source.ACCESSIBILITY) true else null
                val qualifies = minFare != null // auto-accept is on for this platform: no alerts, no review
                if (minFare != null && offer.fare != null && offer.fare >= minFare && source == Source.NOTIFICATION) {
                    AutoAcceptGate.request(platform, offer.id, now)
                    OfferAccessibilityService.wake()
                }
                if (outcome == Outcome.DUPLICATE) {
                    if (tapped == true) { OfferInbox.appendAutoAccept(ctx, offer.id, true, now); RidePilotEvents.emit("ridepilot:inbox") }
                    return Outcome.DUPLICATE
                }
                val eval = if (cfg.configured) {
                    Evaluator.evaluate(offer, pcfg.rules, pcfg.calc)
                } else {
                    // Never present an unconfigured verdict as a recommendation.
                    Evaluator.evaluate(offer, emptyList(), pcfg.calc).copy(verdict = com.ridepilot.driver.engine.Verdict.REVIEW)
                }
                Health.clearWithdrawn(ctx, platform)
                Health.noteOffer(ctx, offer, eval.verdict.name, now, notificationKey)
                OfferInbox.appendOffer(ctx, offer, eval.verdict.name, eval.headline)
                // A ride RidePilot is accepting for you needs no alert and must not pull you into an app.
                if (!(qualifies && source != Source.SIMULATION) && Alerts.shouldAlert(cfg, eval.verdict, now)) {
                    Alerts.postOffer(ctx, offer, eval, cfg.configured, silentUpdate = outcome == Outcome.UPDATED_OFFER)
                }
                if (tapped == true) OfferInbox.appendAutoAccept(ctx, offer.id, true, now)
                RidePilotEvents.emit("ridepilot:inbox")
                return outcome
            }
        }
    }
}
