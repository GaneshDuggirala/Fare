package com.ridepilot.driver.engine

import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * Kotlin mirror of src/domain/calc.ts + rules.ts. It exists only so a verdict can be shown in an
 * alert while the JS runtime is not running. Both implementations are verified against
 * fixtures/engine-cases.json.
 */
enum class Verdict { ACCEPTABLE, REVIEW, REJECT }

data class Rule(
    val id: String,
    val label: String,
    val metric: String,
    val op: String,
    val value: Double,
    val mustPass: Boolean,
) {
    companion object {
        fun fromJson(o: JSONObject) = Rule(
            id = o.getString("id"),
            label = o.optString("label", o.getString("id")),
            metric = o.getString("metric"),
            op = o.getString("op"),
            value = o.getDouble("value"),
            mustPass = o.optString("strictness") == "must",
        )
    }
}

data class CalcConfig(
    val mileage: Double,
    val fuelPrice: Double,
    val maintenancePerKm: Double,
    val assumedSpeedKmph: Double,
    val perKmTrip: Boolean,
    val earningsNet: Boolean,
    val commissionPct: Double?,
)

data class Profit(
    val totalKm: Double?,
    val totalMin: Double?,
    val durationEstimated: Boolean,
    val fuelCost: Double?,
    val maintenance: Double?,
    val platformDeduction: Double?,
    val netEarnings: Double?,
    val perKm: Double?,
    val perHour: Double?,
    val netPerKm: Double?,
    val netPerHour: Double?,
)

data class RuleOutcome(val rule: Rule, val actual: Double?, val estimated: Boolean, val outcome: String, val message: String)

data class Evaluation(val verdict: Verdict, val profit: Profit, val results: List<RuleOutcome>, val headline: String)

object Evaluator {
    fun profit(o: Offer, c: CalcConfig): Profit {
        val speed = if (c.assumedSpeedKmph > 0) c.assumedSpeedKmph else 22.0
        val fare = o.fare
        val pickupKm = o.pickupDistanceKm
        val tripKm = o.tripDistanceKm
        val totalKm = tripKm?.let { it + (pickupKm ?: 0.0) }
        val tripMin = o.tripDurationMin ?: tripKm?.let { it / speed * 60 }
        val pickupMin = o.pickupEtaMin ?: pickupKm?.let { it / speed * 60 }
        val totalMin = tripMin?.let { it + (pickupMin ?: 0.0) }
        val durationEstimated = totalMin != null && (o.tripDurationMin == null || (pickupKm != null && o.pickupEtaMin == null))
        val fuel = totalKm?.let { if (c.mileage > 0) it * c.fuelPrice / c.mileage else 0.0 }
        val maint = totalKm?.let { it * c.maintenancePerKm }
        val deduction = fare?.let { it * (c.commissionPct ?: 0.0) / 100.0 }
        val net = if (fare != null && fuel != null && maint != null && deduction != null) fare - fuel - maint - deduction else null
        fun div(a: Double?, b: Double?) = if (a == null || b == null || b <= 0) null else a / b
        val kmBase = if (c.perKmTrip) tripKm else totalKm
        val hours = totalMin?.let { it / 60.0 }
        return Profit(
            totalKm, totalMin, durationEstimated, fuel, maint, deduction, net,
            perKm = div(fare, kmBase), perHour = div(fare, hours),
            netPerKm = div(net, kmBase), netPerHour = div(net, hours),
        )
    }

    private fun metric(name: String, o: Offer, p: Profit, c: CalcConfig): Pair<Double?, Boolean> {
        val speed = if (c.assumedSpeedKmph > 0) c.assumedSpeedKmph else 22.0
        return when (name) {
            "fare" -> o.fare to false
            "perKm" -> (if (c.earningsNet) p.netPerKm else p.perKm) to false
            "perHour" -> (if (c.earningsNet) p.netPerHour else p.perHour) to p.durationEstimated
            "netProfit" -> p.netEarnings to true
            "pickupKm" -> o.pickupDistanceKm to false
            "pickupMin" -> if (o.pickupEtaMin != null) o.pickupEtaMin to false
            else (o.pickupDistanceKm?.let { it / speed * 60 }) to true
            "tripKm" -> o.tripDistanceKm to false
            "tripMin" -> if (o.tripDurationMin != null) o.tripDurationMin to false
            else (o.tripDistanceKm?.let { it / speed * 60 }) to true
            "totalKm" -> p.totalKm to false
            else -> null to false
        }
    }

    private fun r2(x: Double) = Math.round(x * 100) / 100.0

    private fun compare(a: Double, op: String, t: Double): Boolean {
        val x = r2(a)
        val y = r2(t)
        return when (op) {
            ">=" -> x >= y
            ">" -> x > y
            "<=" -> x <= y
            "<" -> x < y
            else -> false
        }
    }

    fun evaluate(o: Offer, rules: List<Rule>, c: CalcConfig): Evaluation {
        val p = profit(o, c)
        val results = rules.map { r ->
            val (v, est) = metric(r.metric, o, p, c)
            val outcome = if (v == null) "unknown" else if (compare(v, r.op, r.value)) "pass" else "fail"
            RuleOutcome(r, v, est, outcome, message(r, outcome, v, est))
        }
        val verdict = when {
            results.any { it.outcome == "fail" && it.rule.mustPass } -> Verdict.REJECT
            results.any { it.outcome != "pass" } -> Verdict.REVIEW
            else -> Verdict.ACCEPTABLE
        }
        return Evaluation(verdict, p, results, headline(o, verdict, p, results))
    }

    /* ---------------------------- wording ---------------------------- */

    private fun num(n: Double, decimals: Int): String {
        val fixed = String.format(Locale.US, "%.${decimals}f", Math.abs(n))
        val parts = fixed.split('.')
        val intPart = parts[0]
        val grouped = if (intPart.length <= 3) intPart else {
            val last3 = intPart.takeLast(3)
            val rest = intPart.dropLast(3).reversed().chunked(2).joinToString(",").reversed()
            "$rest,$last3"
        }
        val sign = if (n < 0 && fixed.toDouble() != 0.0) "-" else ""
        return sign + grouped + if (parts.size > 1) ".${parts[1]}" else ""
    }

    fun rupees(n: Double) = (if (n < 0) "-" else "") + "₹" + num(Math.abs(n), 0)
    private fun km(n: Double) = "${num(n, if (n < 10) 1 else 0)} km"
    private fun mins(n: Double): String {
        val m = Math.round(n).toInt()
        return if (m < 60) "$m min" else if (m % 60 == 0) "${m / 60} h" else "${m / 60} h ${m % 60} min"
    }

    private fun name(metric: String) = when (metric) {
        "fare" -> "Fare"
        "perKm" -> "Earnings per km"
        "perHour" -> "Earnings per hour"
        "netProfit" -> "Net profit"
        "pickupKm" -> "Pickup distance"
        "pickupMin" -> "Pickup time"
        "tripKm" -> "Trip distance"
        "tripMin" -> "Trip duration"
        "totalKm" -> "Total distance (with pickup)"
        else -> metric
    }

    private fun fmt(metric: String, v: Double) = when (metric) {
        "fare", "netProfit" -> rupees(v)
        "perKm" -> "₹${num(v, 1)}/km"
        "perHour" -> "₹${num(v, 0)}/h"
        "pickupMin", "tripMin" -> mins(v)
        else -> km(v)
    }

    private fun message(r: Rule, outcome: String, actual: Double?, estimated: Boolean): String {
        val n = name(r.metric)
        val t = fmt(r.metric, r.value)
        if (outcome == "unknown" || actual == null) return "$n is not shown in this offer, so \"${r.label}\" (${r.op} $t) could not be checked."
        val a = (if (estimated) "≈" else "") + fmt(r.metric, actual)
        val pass = outcome == "pass"
        return when (r.op) {
            ">=" -> if (pass) "$n $a meets your $t minimum." else "$n $a is below your $t minimum."
            "<=" -> if (pass) "$n $a is within your $t limit." else "$n $a exceeds your $t limit."
            ">" -> if (pass) "$n $a is above $t." else "$n $a is not above $t."
            else -> if (pass) "$n $a is under $t." else "$n $a is not under $t."
        }
    }

    private fun headline(o: Offer, v: Verdict, p: Profit, results: List<RuleOutcome>): String {
        val bits = ArrayList<String>()
        o.fare?.let { bits.add(rupees(it)) }
        p.totalKm?.let { bits.add(km(it)) }
        p.netEarnings?.let { bits.add("net ≈${rupees(it)}") }
        p.perKm?.let { bits.add("₹${num(it, 1)}/km") }
        val blocker = results.firstOrNull { it.outcome == "fail" && it.rule.mustPass } ?: results.firstOrNull { it.outcome != "pass" }
        val tail = if (v == Verdict.ACCEPTABLE || blocker == null) "" else " — ${blocker.message}"
        return bits.joinToString(" · ") + tail
    }
}

fun rulesFromJson(arr: JSONArray?): List<Rule> =
    if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { arr.optJSONObject(it)?.let(Rule::fromJson) }
