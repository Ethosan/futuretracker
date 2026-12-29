package dev.ethantam.floe.core

// One status per account (need care, payout ready, on track) and payout estimates, as in src/app/status.js.

data class AccountState(val group: String, val line: String, val tone: String)

data class PayoutPlan(val ready: Boolean, val date: String?, val amount: Double?, val whenText: String)

/** Twin accounts are told apart by the last digits of their account number. */
fun accountTag(a: Account): String {
    val runs = Regex("\\d+").findAll(a.label).map { it.value }.toList()
    return if (runs.isEmpty()) "" else "#" + runs.last().takeLast(4)
}

fun shortName(a: Account): String =
    a.nickname.ifEmpty {
        listOf(a.firmName.split(" ").firstOrNull() ?: "", if (a.size != 0.0) Math.round(a.size / 1000).toString() + "K" else "")
            .filter { it.isNotEmpty() }.joinToString(" ")
    }.ifEmpty { a.label }

private fun cap(s: String) = s.replaceFirstChar { it.uppercaseChar() }

/** care: near the drawdown floor or the daily loss limit. payout: a payout looks ready. ok: everything else. */
fun accountState(a: Account, m: Metrics): AccountState {
    if (a.status == "pending") return AccountState("ok", "Not started", "")
    ruleWarnings(a, m).firstOrNull { it.level >= 2 }?.let { return AccountState("care", cap(it.text), "warn") }
    if (m.hints.any { it.kind == "payout" }) return AccountState("payout", "Payout ready", "pos")
    if (m.hints.any { it.kind == "passed" }) return AccountState("ok", "Target reached", "pos")
    if (m.phase == "eval" && m.target != null) {
        val left = m.target - m.pnl
        if (left > 0) return AccountState("ok", "${money(left)} to pass", "")
        if (m.minDays != null && m.tradingDays < m.minDays) return AccountState("ok", "${jsNumber(m.minDays - m.tradingDays)} more days to pass", "")
        return AccountState("ok", "Target reached", "pos")
    }
    if (m.guardLine.isNotEmpty() && !m.rules.reviewPayout) return AccountState("ok",m.guardLine,"")
    if (m.phase == "funded" && !m.rules.reviewPayout) {
        if (m.minDays != null && m.winDays < m.minDays) return AccountState("ok", "Payout in ${jsNumber(m.minDays - m.winDays)} days", "")
        val minPayout = m.rules.minPayout
        if (minPayout.set() && m.cyclePnl < minPayout!!) return AccountState("ok", "${money(minPayout - m.cyclePnl)} to payout", "")
    }
    if (m.trades == 0 && m.tradingDays == 0) return AccountState("ok", "No trades yet", "")
    return AccountState("ok", if (m.todayPnl != 0.0) "${money(m.todayPnl, sign = true)} today" else "Flat today", if (m.todayPnl != 0.0) cls(m.todayPnl) else "")
}

/** One payout estimate per account: when, how much after the split and cap, and whether it can be asked for now. */
fun payoutPlan(a: Account, m: Metrics, today: String, thisYear: Int = java.time.LocalDate.now().year): PayoutPlan {
    val r = m.rules
    fun cut(v: Double) = payoutFigures(r, v).net
    if (m.phase == "eval") {
        if (m.hints.any { it.kind == "passed" } || a.status == "passed") return PayoutPlan(false, null, null, "Passed. Payouts start once it's funded")
        val left = m.target?.let { kotlin.math.max(0.0, it - m.pnl) }
        return PayoutPlan(false, null, null, if (left != null && left != 0.0) "After you pass, ${money(left)} to go" else "After you pass")
    }
    if (r.reviewPayout) return PayoutPlan(false, null, null, "Verify payout terms with the firm")
    if (m.guardLine.isNotEmpty()) return PayoutPlan(false,null,null,m.guardLine)
    val s = accountState(a, m)
    if (s.group == "payout") return PayoutPlan(true, today, cut(m.cyclePnl), "Ready now")
    if (m.minDays != null && m.winDays < m.minDays) {
        val n = (m.minDays - m.winDays).toInt()
        val date = Market.addTradingDays(plusDays(today, 1), n - 1)
        return PayoutPlan(false, date, if (m.cyclePnl > 0) cut(m.cyclePnl) else null, "${niceDate(date, thisYear)}, after $n more winning ${if (n == 1) "day" else "days"}")
    }
    // The minimum payout is on the amount you request, so a plan that pays half your profit needs twice as much.
    val need = if (r.minPayout.set()) r.minPayout!! / payoutFigures(r, 1.0).pct else 0.0
    if (need != 0.0 && m.cyclePnl < need) return PayoutPlan(false, null, if (m.cyclePnl > 0) cut(m.cyclePnl) else null, "${money(need - m.cyclePnl)} more profit to go")
    return PayoutPlan(false, null, if (m.cyclePnl > 0) cut(m.cyclePnl) else null, if (m.cyclePnl > 0) "Check your firm's payout rules" else "No profit since the last payout yet")
}
