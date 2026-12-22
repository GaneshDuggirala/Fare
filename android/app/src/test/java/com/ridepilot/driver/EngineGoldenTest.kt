package com.ridepilot.driver

import com.ridepilot.driver.engine.CalcConfig
import com.ridepilot.driver.engine.Evaluator
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Rule
import com.ridepilot.driver.engine.Source
import com.ridepilot.driver.engine.rulesFromJson
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

/** Runs fixtures/engine-cases.json — the same file the TypeScript engine is tested against. */
class EngineGoldenTest {
    private fun fixture(): JSONObject {
        val f = listOf("../../fixtures/engine-cases.json", "../fixtures/engine-cases.json", "fixtures/engine-cases.json")
            .map(::File).first { it.exists() }
        return JSONObject(f.readText())
    }

    private fun JSONObject.dbl(k: String): Double? = if (!has(k) || isNull(k)) null else getDouble(k)

    @Test fun goldenCases() {
        val root = fixture()
        val d = root.getJSONObject("defaults")
        val cases = root.getJSONArray("cases")
        for (i in 0 until cases.length()) {
            val c = cases.getJSONObject(i)
            val name = c.getString("name")
            val o = c.getJSONObject("offer")
            val offer = Offer(
                "t", Platform.RAPIDO, 0, Source.NOTIFICATION, o.dbl("fare"), null, null,
                o.dbl("pickupDistanceKm"), o.dbl("pickupEtaMin"), o.dbl("tripDistanceKm"), o.dbl("tripDurationMin"), null, 1.0,
            )
            val rules: List<Rule> = rulesFromJson(if (c.has("rules")) c.getJSONArray("rules") else d.getJSONArray("rules"))
            val cfg = CalcConfig(
                mileage = d.getDouble("mileage"),
                fuelPrice = d.getDouble("fuelPrice"),
                maintenancePerKm = d.getDouble("maintenancePerKm"),
                assumedSpeedKmph = d.getDouble("assumedSpeedKmph"),
                perKmTrip = (if (c.has("perKmBasis")) c.getString("perKmBasis") else d.getString("perKmBasis")) == "trip",
                earningsNet = (if (c.has("earningsBasis")) c.getString("earningsBasis") else d.getString("earningsBasis")) == "net",
                commissionPct = if (c.has("commissionPct")) c.getDouble("commissionPct") else null,
            )
            val ev = Evaluator.evaluate(offer, rules, cfg)
            val expect = c.getJSONObject("expect")
            assertEquals("verdict: $name", expect.getString("verdict"), ev.verdict.name)

            val metrics = expect.optJSONObject("metrics")
            if (metrics != null) {
                val p = ev.profit
                val actual = mapOf(
                    "totalKm" to p.totalKm, "totalMin" to p.totalMin, "fuelCost" to p.fuelCost, "maintenance" to p.maintenance,
                    "platformDeduction" to p.platformDeduction, "netEarnings" to p.netEarnings, "perKm" to p.perKm,
                    "perHour" to p.perHour, "netPerKm" to p.netPerKm,
                )
                metrics.keys().forEach { k ->
                    val want = metrics.dbl(k)
                    val got = actual.getValue(k)
                    if (want == null) assertNull("$name / $k", got)
                    else assertEquals("$name / $k", want, Math.round(got!! * 100) / 100.0, 0.0001)
                }
            }
            val outcomes = expect.getJSONObject("outcomes")
            outcomes.keys().forEach { id ->
                assertEquals("$name / rule $id", outcomes.getString(id), ev.results.first { it.rule.id == id }.outcome)
            }
        }
    }

    @Test fun messagesMatchTheTypeScriptWording() {
        val offer = Offer("t", Platform.RAPIDO, 0, Source.NOTIFICATION, 72.0, null, null, 1.0, 4.0, 5.0, 15.0, null, 1.0)
        val rule = Rule("minFare", "Minimum fare", "fare", ">=", 80.0, true)
        val ev = Evaluator.evaluate(offer, listOf(rule), CalcConfig(40.0, 100.0, 0.6, 22.0, false, false, null))
        assertEquals("Fare ₹72 is below your ₹80 minimum.", ev.results[0].message)
    }
}
