package dev.ethantam.floe.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.test.fail

// Checks the Kotlin engine against the website's own engine. The file comes from scripts/android-golden.mjs.
class GoldenTest {
    private val golden: JsonObject = Json.parseToJsonElement(javaClass.getResourceAsStream("/golden.json")!!.bufferedReader().readText()).jsonObject
    private val thisYear = golden["thisYear"]!!.jsonPrimitive.int

    private fun same(path: String, want: JsonElement?, got: JsonElement?) {
        when {
            want == null || want is JsonNull -> assertTrue(got == null || got is JsonNull, "$path: want null, got $got")
            want is JsonObject -> {
                if (got !is JsonObject) fail("$path: want object, got $got")
                for ((k, v) in want) same("$path.$k", v, got[k])
            }
            want is JsonArray -> {
                if (got !is JsonArray) fail("$path: want array, got $got")
                assertEquals(want.size, got.size, "$path: length")
                want.indices.forEach { same("$path[$it]", want[it], got[it]) }
            }
            else -> {
                val w = want as JsonPrimitive
                val g = got as? JsonPrimitive ?: fail("$path: want $w, got $got")
                if (!w.isString && w.doubleOrNull != null) {
                    val gd = g.doubleOrNull ?: fail("$path: want number $w, got $g")
                    assertTrue(kotlin.math.abs(w.doubleOrNull!! - gd) < 1e-6, "$path: want $w, got $g")
                } else if (w.booleanOrNull != null && !w.isString) assertEquals(w.booleanOrNull, g.booleanOrNull, path)
                else assertEquals(w.contentOrNull, g.contentOrNull, path)
            }
        }
    }

    private fun n(v: Double?) = if (v == null) JsonNull else JsonPrimitive(v)

    private fun metricsJson(m: Metrics) = JsonObject(mapOf(
        "dailyBreach" to JsonPrimitive(m.dailyBreach), "earnedContracts" to JsonPrimitive(m.earnedContracts),
        "phase" to JsonPrimitive(m.phase), "start" to n(m.start), "from" to JsonPrimitive(m.from), "trades" to JsonPrimitive(m.trades),
        "pnl" to n(m.pnl), "balance" to n(m.balance), "floor" to n(m.floor), "room" to n(m.room), "roomPct" to n(m.roomPct),
        "floorHit" to JsonPrimitive(m.floorHit), "dailyHit" to JsonPrimitive(m.dailyHit),
        "lowestRoom" to n(m.lowestRoom), "todayPnl" to n(m.todayPnl), "dll" to n(m.dll), "dllRoom" to n(m.dllRoom), "target" to n(m.target),
        "targetPct" to n(m.targetPct), "tradingDays" to JsonPrimitive(m.tradingDays), "minDays" to n(m.minDays), "bestDay" to n(m.bestDay),
        "consistency" to n(m.consistency), "consistencyLimit" to n(m.consistencyLimit), "consistencyOk" to JsonPrimitive(m.consistencyOk),
        "payouts" to JsonPrimitive(m.payouts), "paidOut" to n(m.paidOut), "cyclePnl" to n(m.cyclePnl), "winDays" to JsonPrimitive(m.winDays),
        "lastTrade" to JsonPrimitive(m.lastTrade), "hints" to JsonArray(m.hints.map { JsonPrimitive(it.kind) }),
    ))

    private fun journal(o: JsonObject) = Journal(
        accounts = o["accounts"]!!.jsonArray.map(Records::account),
        trades = o["trades"]!!.jsonArray.map(Records::trade),
        liveTrades = o["enriched"]!!.jsonArray.map(Records::trade),
        txns = o["txns"]!!.jsonArray.map(Records::txn),
        logos = o["logos"]!!.jsonArray.map { val l = it.jsonObject; Marks.Logo(l["id"]!!.jsonPrimitive.content, l["glyph"]?.jsonPrimitive?.contentOrNull, l["color"]?.jsonPrimitive?.contentOrNull) },
    )

    @Test
    fun accountsMatchTheWebsite() {
        for ((ci, c) in golden["cases"]!!.jsonArray.withIndex()) {
            val case = c.jsonObject
            val j = journal(case["journal"]!!.jsonObject)
            val today = case["today"]!!.jsonPrimitive.content
            assertEquals(today, Market.tradingToday(Instant.ofEpochMilli(case["now"]!!.jsonPrimitive.long)), "case $ci today")
            for (want in case["accounts"]!!.jsonArray) {
                val w = want.jsonObject
                val a = j.accounts.first { it.id == w["id"]!!.jsonPrimitive.content }
                val m = accountMetrics(a, j.trades, j.txns, today)
                val p = "case $ci ${a.id}"
                same("$p metrics", w["m"], metricsJson(m))
                val s = accountState(a, m)
                same("$p state", w["state"], JsonObject(mapOf("group" to JsonPrimitive(s.group), "line" to JsonPrimitive(s.line), "tone" to JsonPrimitive(s.tone))))
                val plan = payoutPlan(a, m, today, thisYear)
                same("$p plan", w["plan"], JsonObject(mapOf("ready" to JsonPrimitive(plan.ready), "date" to (plan.date?.let { JsonPrimitive(it) } ?: JsonNull), "amount" to (plan.amount?.let { JsonPrimitive(it) } ?: JsonNull), "when" to JsonPrimitive(plan.whenText))))
                same("$p warnings", w["warnings"], JsonArray(ruleWarnings(a, m).map { JsonObject(mapOf("kind" to JsonPrimitive(it.kind), "level" to JsonPrimitive(it.level), "text" to JsonPrimitive(it.text))) }))
                same("$p progress", w["progress"], n(payoutProgress(m)))
                same("$p tag", w["tag"], JsonPrimitive(accountTag(a)))
                same("$p name", w["name"], JsonPrimitive(shortName(a)))
            }
            val cash = cashSummary(j.txns)
            same("case $ci cash", case["cash"], JsonObject(mapOf("spent" to n(cash.spent), "received" to n(cash.received), "pending" to n(cash.pending), "net" to n(cash.net))))
        }
    }

    @Test
    fun widgetSummaryMatchesTheWebsite() {
        for ((ci, c) in golden["cases"]!!.jsonArray.withIndex()) {
            val case = c.jsonObject
            val got = widgetSnapshot(journal(case["journal"]!!.jsonObject), Instant.ofEpochMilli(case["now"]!!.jsonPrimitive.long), thisYear)
            same("case $ci snapshot", case["snapshot"], got)
        }
    }

    @Test
    fun marketClockMatchesTheWebsite() {
        for (x in golden["market"]!!.jsonArray) {
            val o = x.jsonObject
            val at = Instant.ofEpochMilli(o["at"]!!.jsonPrimitive.long)
            val d = o["day"]!!.jsonPrimitive.content
            assertEquals(o["session"]!!.jsonPrimitive.content, Market.sessionDay(at), "session $at")
            val s = Market.nySession(at)
            assertEquals(o["open"]!!.jsonPrimitive.booleanOrNull, s.open, "open $at")
            assertEquals(o["until"]!!.jsonPrimitive.long, s.until.toEpochMilli(), "until $at")
            assertEquals(o["trading"]!!.jsonPrimitive.booleanOrNull, Market.isTradingDay(d), "trading $d")
            assertEquals(o["plus3"]!!.jsonPrimitive.content, Market.addTradingDays(d, 3), "plus3 $d")
            assertEquals(o["six"]!!.jsonPrimitive.long, Market.nyTime(d, 18 * 60).toEpochMilli(), "six $d")
            val p = Market.dayPlan(d)
            same("plan $d", o["plan"], JsonObject(mapOf("name" to JsonPrimitive(p.name), "stocks" to JsonPrimitive(p.stocks), "futures" to JsonPrimitive(p.futures), "stocksClose" to JsonPrimitive(p.stocksClose), "futuresClose" to JsonPrimitive(p.futuresClose))))
        }
    }

    @Test
    fun wordsMatchTheWebsite() {
        val w = golden["words"]!!.jsonObject
        for (x in w["money"]!!.jsonArray) {
            val a = x.jsonArray
            val v = a[0].jsonPrimitive.doubleOrNull!!
            assertEquals(a[1].jsonPrimitive.content, money(v), "money $v")
            assertEquals(a[2].jsonPrimitive.content, money(v, sign = true), "money signed $v")
        }
        for (x in w["pct"]!!.jsonArray) {
            val a = x.jsonArray
            assertEquals(a[1].jsonPrimitive.doubleOrNull, payoutPctFrom(a[0].jsonPrimitive.content), "pct ${a[0]}")
        }
        for (x in w["split"]!!.jsonArray) {
            val a = x.jsonArray
            assertEquals(a[1].jsonPrimitive.doubleOrNull!!, splitShare(a[0].jsonPrimitive.content), 1e-9, "split ${a[0]}")
        }
        for (x in w["figures"]!!.jsonArray) {
            val a = x.jsonArray
            val r = Records.rules(a[0].jsonObject, 0.0)
            val f = payoutFigures(r, a[1].jsonPrimitive.doubleOrNull!!)
            same("figures ${a[0]}", a[2], JsonObject(mapOf("gross" to JsonPrimitive(f.gross), "net" to JsonPrimitive(f.net), "pct" to JsonPrimitive(f.pct))))
        }
    }

    @Test
    fun presetsLoad() {
        assertTrue(Presets.firms.isNotEmpty())
        assertTrue(Presets.firms.all { f -> f.plans.all { it.sizes.isNotEmpty() } })
    }
}
