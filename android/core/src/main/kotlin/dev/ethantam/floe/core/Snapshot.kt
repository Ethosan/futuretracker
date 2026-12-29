package dev.ethantam.floe.core

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.Instant

// The summary the home screen widgets draw, worked out the same way as the website's src/app/widgets.js.
// The native app builds it straight from its own copy of your journal, so the widgets never wait on the website.

data class Journal(
    val accounts: List<Account>,
    val trades: List<Trade>,
    /** Trades that count for today's P&L (live trades, without backtests). */
    val liveTrades: List<Trade> = trades,
    val txns: List<Txn> = emptyList(),
    val logos: List<Marks.Logo> = emptyList(),
)

private val ORDER = mapOf("care" to 0, "payout" to 1, "ok" to 2)

private fun clamp(v: Double?): Double? = if (v == null || v.isNaN() || v.isInfinite()) null else v.coerceIn(0.0, 1.0)

private fun num(v: Double?): JsonPrimitive = when {
    v == null -> JsonPrimitive(null as Number?)
    v == Math.rint(v) && kotlin.math.abs(v) < 1e15 -> JsonPrimitive(v.toLong())
    else -> JsonPrimitive(v)
}

fun widgetSnapshot(j: Journal, now: Instant, thisYear: Int = java.time.LocalDate.now().year): JsonObject {
    val day = Market.tradingToday(now)
    val todays = j.liveTrades.filter { it.date == day }
    val pnl = todays.sumOf { it.netPnl }
    val traded = todays.map { it.account }.filter { it.isNotEmpty() }.toSet()

    class Row(val a: Account, val m: Metrics, val s: AccountState, val p: PayoutPlan)
    val rows = j.accounts.filter { it.status in ACTIVE }.map { a ->
        val m = accountMetrics(a, j.trades, j.txns, day)
        Row(a, m, accountState(a, m), payoutPlan(a, m, day, thisYear))
    }.sortedWith(compareBy<Row> { ORDER.getValue(it.s.group) }.thenBy { it.m.roomPct ?: 1.0 })

    // The account with the least daily loss room left, among those with a daily limit.
    val dll = rows.filter { it.m.dll != null && it.a.status != "pending" }.minByOrNull { it.m.dllRoom!! }
    val ready = rows.filter { it.p.ready }.sortedByDescending { it.p.amount ?: 0.0 }
    val coming = rows.filter { !it.p.ready && it.m.phase == "funded" && it.p.date != null }.sortedBy { it.p.date }
    val next = ready.firstOrNull() ?: coming.firstOrNull()
    val after = if (ready.isNotEmpty()) ready.getOrNull(1) ?: coming.firstOrNull() else coming.getOrNull(1)
    val ny = Market.nySession(now)
    fun tag(a: Account) = accountTag(a).removePrefix("#")
    fun plural(n: Int, one: String, many: String) = "$n ${if (n == 1) one else many}"

    return buildJsonObject {
        put("v", 1)
        put("at", now.toEpochMilli())
        put("day", day)
        put("dayEnds", Market.nyTime(day, 18 * 60).toEpochMilli())
        put("today", buildJsonObject {
            put("pnl", Math.round(pnl))
            put("text", money(pnl, sign = true))
            put("sub", if (todays.isEmpty()) "No trades yet" else "${plural(todays.count { !it.excluded }, "trade", "trades")} · ${plural(traded.size, "account", "accounts")}")
        })
        put("loss", if (dll == null) JsonPrimitive(null as String?) else buildJsonObject {
            val m = dll.m
            put("name", shortName(dll.a))
            put("room", Math.round(m.dllRoom!!))
            put("limit", num(m.dll))
            put("text", money(kotlin.math.max(0.0, m.dllRoom)))
            put("sub", "${shortName(dll.a)} · ${money(m.dll!!)} daily limit")
            put("pct", num(clamp(m.dllRoom / m.dll)))
        })
        put("counts", buildJsonObject {
            put("active", rows.size)
            put("care", rows.count { it.s.group == "care" })
            put("payout", rows.count { it.s.group == "payout" })
        })
        put("accounts", buildJsonArray {
            for (r in rows.take(4)) add(buildJsonObject {
                val mk = Marks.markFor(r.a, j.logos)
                val funded = r.m.phase == "funded"
                val minPayout = (r.m.cycleTarget ?: r.m.rules.minPayout).takeUnless { r.m.rules.reviewPayout }
                val mid = if (funded) (if (minPayout.set()) kotlin.math.max(0.0, r.m.cyclePnl) / minPayout!! else null) else r.m.targetPct
                put("id", r.a.id)
                put("name", shortName(r.a))
                put("tag", tag(r.a))
                put("glyph", mk.glyph)
                put("color", mk.hex)
                put("line", if (r.s.group == "payout" && funded) "Payout ready · ${money((r.p.amount ?: 0).toDouble())}" else r.s.line)
                put("tone", if (r.s.group == "care") "risk" else if (r.s.group == "payout" || r.s.tone == "pos") "pos" else "")
                put("room", num(clamp(r.m.roomPct)))
                put("mid", num(clamp(mid)))
                put("pay", num(if (funded) clamp(payoutProgress(r.m)) else null))
            })
        })
        put("payout", if (next == null) JsonPrimitive(null as String?) else buildJsonObject {
            put("name", shortName(next.a))
            put("ready", next.p.ready)
            put("amount", num(next.p.amount?.toDouble()))
            put("text", next.p.amount?.let { money(it.toDouble()) } ?: "")
            put("when", if (next.p.ready) "ready now" else next.p.whenText)
            put("pct", num(if (next.p.ready) 1.0 else clamp(payoutProgress(next.m)) ?: 0.0))
            put("then", if (after == null) "" else "Then ${shortName(after.a)} ${if (after.p.ready) "is ready too" else "· " + after.p.whenText}")
        })
        put("ny", buildJsonObject {
            put("open", ny.open)
            put("at", ny.until.toEpochMilli())
        })
    }
}
