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

/** One attempt per offer, and a cooldown per platform so a re-rendered card can never be tapped twice. */
object AutoAcceptGate {
    private const val COOLDOWN_MS = 20_000L
    private val lastAt = HashMap<Platform, Long>()
    private val lastId = HashMap<Platform, String>()

    @Synchronized fun allow(platform: Platform, offerId: String, now: Long): Boolean {
        if (lastId[platform] == offerId) return false
        if (now - (lastAt[platform] ?: 0L) < COOLDOWN_MS) return false
        lastId[platform] = offerId
        lastAt[platform] = now
        return true
    }

    @Synchronized fun reset() { lastAt.clear(); lastId.clear() }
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
        /** Supplied only by the accessibility service: taps the platform's own Accept button. */
        tapAccept: (() -> Boolean)? = null,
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
                when (val r = if (source == Source.SIMULATION) Dedupe.Result.New else Dedupe.reconcile(last, withdrawn, c.offer)) {
                    is Dedupe.Result.Duplicate -> return Outcome.DUPLICATE
                    is Dedupe.Result.Same -> { offer = r.merged; outcome = Outcome.UPDATED_OFFER }
                    is Dedupe.Result.New -> { offer = c.offer; outcome = Outcome.NEW_OFFER }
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
                if (Alerts.shouldAlert(cfg, eval.verdict, now)) {
                    Alerts.postOffer(ctx, offer, eval, cfg.configured, silentUpdate = outcome == Outcome.UPDATED_OFFER)
                }
                if (tapAccept != null && cfg.configured && source == Source.ACCESSIBILITY &&
                    platform in cfg.autoAccept && eval.verdict == com.ridepilot.driver.engine.Verdict.ACCEPTABLE &&
                    AutoAcceptGate.allow(platform, offer.id, now)
                ) {
                    val tapped = runCatching { tapAccept() }.getOrDefault(false)
                    OfferInbox.appendAutoAccept(ctx, offer.id, tapped, now)
                    if (tapped) Alerts.notifyAutoAccepted(ctx, offer)
                }
                RidePilotEvents.emit("ridepilot:inbox")
                return outcome
            }
        }
    }
}
