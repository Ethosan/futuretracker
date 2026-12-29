package dev.ethantam.floe.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlin.math.max
import kotlin.math.min

// Accounts, transactions and the prop firm rule engine, the same as the website's src/app/model.js.
// Pure Kotlin with no Android code, so it can be tested on its own and shared with an iPhone app later.

val ACTIVE = setOf("pending", "eval", "passed", "funded", "live")
val INCOME = setOf("Payout", "Refund", "Other income")

/** One phase's rules. Numbers are null when the plan doesn't set them, as in the website's records. */
data class Rules(
    val start: Double? = null,
    val target: Double? = null,
    val dd: Double? = null,
    val ddType: String = "eod",
    val lockFloor: Double? = null,
    val dll: Double? = null,
    val consistency: Double? = null,
    val minDays: Double? = null,
    val winningDayMin: Double? = null,
    val minPayout: Double? = null,
    val payoutCap: Double? = null,
    val payoutPct: Double? = null,
    val balanceOffset: Double = 0.0,
    val lifetimeLeft: Double? = null,
    val paceCents: Boolean = false,
    /** False when the record has no payoutPct at all (older accounts), which the engine fills from the plan. */
    val hasPayoutPct: Boolean = true,
    val consistencyWindow: String = "",
    val consistencySchedule: String = "",
    val hasGuard: Boolean = false,
    val minBalance: Double? = null,
    val intervalDays: Double? = null,
    val raisedDll: Double? = null,
    val raiseAt: Double? = null,
    val holdSeconds: Double? = null,
    val holdShare: Double? = null,
    val cycleGoal: Double? = null,
    val dailyProfitCap: Double? = null,
    val strictConsistency: Boolean = false,
    val softDaily: Boolean = false,
    val lockOnRequest: Boolean = false,
    val maxPayouts: Double? = null,
    val lifetimeCap: Double? = null,
    val split: String = "",
    val maxContracts: String = "",
    val reviewPayout: Boolean = false, val lockOnPayout: Boolean = false,
)

data class AccountRules(val eval: Rules, val funded: Rules, val price: Double? = null, val resetFee: Double? = null, val activationFee: Double? = null, val planType: String? = null)

data class Mark(val glyph: String? = null, val color: String? = null, val style: String? = null)

data class Account(
    val id: String,
    val firm: String = "",
    val firmName: String = "",
    val plan: String = "",
    val planName: String = "",
    val size: Double = 50000.0,
    val label: String = "",
    val nickname: String = "",
    val status: String = "pending",
    val purchasedAt: String = "",
    val activatedAt: String = "",
    val passedAt: String = "",
    val fundedAt: String = "",
    val liveAt: String = "",
    val breachedAt: String = "",
    val closedAt: String = "",
    val resets: List<String> = emptyList(),
    val rules: AccountRules = AccountRules(blankRules(50000.0), blankRules(50000.0)),
    val mark: Mark? = null,
)

data class Trade(
    val id: String,
    val account: String = "",
    val date: String = "",
    val netPnl: Double = 0.0,
    val entryTime: String = "",
    val exitTime: String = "",
    val entryAt: String = "", val exitAt: String = "",
    val excluded: Boolean = false, val uncertainHold: Boolean = false,
)

data class Txn(val id: String, val accountId: String = "", val type: String = "", val amount: Double = 0.0, val date: String = "", val pending: Boolean = false, val requestedAt: String = "")

data class Hint(val kind: String, val text: String)

data class Metrics(
    val phase: String,
    val rules: Rules,
    val start: Double,
    val from: String,
    val trades: Int,
    val pnl: Double,
    val balance: Double,
    val floor: Double?,
    val room: Double?,
    val roomPct: Double?,
    val lowestRoom: Double?,
    val todayPnl: Double,
    val dll: Double?,
    val dllRoom: Double?,
    val target: Double?,
    val targetPct: Double?,
    val tradingDays: Int,
    val minDays: Double?,
    val bestDay: Double,
    val consistency: Double?,
    val consistencyLimit: Double?,
    val consistencyOk: Boolean,
    val payouts: Int,
    val paidOut: Double,
    val cyclePnl: Double,
    val winDays: Int,
    val lastTrade: String,
    val daily: List<Pair<String, Double>>,
    val hints: List<Hint>,
    val floorHit: String = "", val dailyHit: Boolean = false,
    val cycleTarget: Double? = null, val guardLine: String = "",
    val earnedContracts: String? = null, val dailyBreach: String? = null,
)

data class Warning(val kind: String, val level: Int, val text: String, val value: Double?)

data class PayoutFigures(val gross: Double, val net: Double, val pct: Double)

/** JavaScript truthiness for a number: null, 0 and NaN count as "not set". */
internal fun Double?.set(): Boolean = this != null && this != 0.0 && !this.isNaN()
internal fun Double?.orZero(): Double = if (this == null || this.isNaN()) 0.0 else this

fun blankRules(size: Double?) = Rules(start = size.orZero())

// ---------- the plan library (src/app/presets.js, exported to presets.json) ----------

object Presets {
    data class Funded(
        val dd: Double?, val ddType: String?, val dll: Double?, val consistency: Double?, val split: String?, val minPayout: Double?,
        val payoutCap: Double?, val maxPayouts: Double?, val rules: String?, val payoutMinDays: Double?, val winningDayMin: Double?, val lifetimeCap: Double?,
        val start: Double?, val lockFloor: Double?, val reviewPayout: Boolean, val lockOnPayout: Boolean,
        val neverLocks: Boolean = false,
    )
    data class Size(
        val size: Double, val price: Double?, val target: Double?, val dd: Double?, val ddType: String?, val lock: String?, val dll: Double?,
        val consistency: Double?, val minDays: Double?, val maxContracts: String?, val resetFee: Double?, val activationFee: Double?, val funded: Funded?, val lockFloor: Double? = null,
    )
    data class Plan(val id: String, val name: String, val type: String, val sizes: List<Size>)
    data class Firm(val id: String, val name: String, val plans: List<Plan>)

    @Volatile private var loaded: List<Firm>? = null

    val firms: List<Firm>
        get() = loaded ?: synchronized(this) {
            loaded ?: parse(Presets::class.java.getResourceAsStream("/presets.json")!!.bufferedReader().readText()).also { loaded = it }
        }

    /** Lets an app hand in the library from its own assets instead of the bundled copy. */
    fun use(json: String) { loaded = parse(json) }

    private fun JsonObject.d(k: String): Double? = (this[k] as? JsonPrimitive)?.doubleOrNull
    private fun JsonObject.s(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull

    fun parse(text: String): List<Firm> = Json.parseToJsonElement(text).jsonArray.map { fe ->
        val f = fe.jsonObject
        Firm(f.s("id")!!, f.s("name") ?: "", f["plans"]!!.jsonArray.map { pe ->
            val p = pe.jsonObject
            Plan(p.s("id")!!, p.s("name") ?: "", p.s("type") ?: "", p["sizes"]!!.jsonArray.map { se ->
                val s = se.jsonObject
                val fu = s["funded"] as? JsonObject
                Size(
                    s.d("size")!!, s.d("price"), s.d("target"), s.d("dd"), s.s("ddType"), s.s("lock"), s.d("dll"), s.d("consistency"), s.d("minDays"),
                    s.s("maxContracts"), s.d("resetFee"), s.d("activationFee"),
                    fu?.let { Funded(it.d("dd"), it.s("ddType"), it.d("dll"), it.d("consistency"), it.s("split"), it.d("minPayout"), it.d("payoutCap"), it.d("maxPayouts"), it.s("rules"), it.d("payoutMinDays"), it.d("winningDayMin"), it.d("lifetimeCap"),
                        it.d("start"), it.d("lockFloor"), it["reviewPayout"]?.jsonPrimitive?.booleanOrNull == true, it["lockOnPayout"]?.jsonPrimitive?.booleanOrNull == true,
                        it["neverLocks"]?.jsonPrimitive?.booleanOrNull == true) },
                    s.d("lockFloor"),
                )
            })
        })
    }

    fun firm(id: String) = firms.find { it.id == id }
    fun plan(firmId: String, planId: String) = firm(firmId)?.plans?.find { it.id == planId }
}

private val NEVER_LOCKS = Regex("^(never locks in eval|no lock in eval)", RegexOption.IGNORE_CASE)

/** The rules an account is bought under, copied from a plan so later library changes never rewrite history. */
private fun Rules.guardDefaults(plan: String, size: Double) : Rules {
    val paceIndex = listOf(25000,50000,100000,150000).indexOf(size.toInt())
    if (paceIndex >= 0) when (plan) {
        "pace-standard" -> return copy(payoutPct = payoutPct ?: 50.0, softDaily = true,
            minBalance = minBalance ?: listOf(26500.0,53000.0,104500.0,156500.0)[paceIndex],
            raiseAt = raiseAt ?: Math.round(size*1.06).toDouble(), raisedDll = raisedDll ?: listOf(1000.0,2000.0,3500.0,5000.0)[paceIndex])
        "pace-instant" -> return copy(payoutPct = payoutPct ?: 50.0,
            raiseAt = raiseAt ?: if (paceIndex>0) Math.round(size*1.06).toDouble() else null,
            raisedDll = raisedDll ?: listOf(null,2000.0,4000.0,5250.0)[paceIndex])
        "pace-flex-c40","pace-flex-c50" -> return copy(payoutPct = payoutPct ?: 50.0)
        "pace-flex-daily" -> return copy(softDaily = true)
    }
    if (hasGuard) return this
    val tiers = listOf(10000,25000,50000,100000,150000)
    val i = tiers.indexOf(size.toInt())
    return when {
        plan == "tradeify-growth-gauntlet" && i >= 0 -> copy(
            minBalance = listOf(11000,26500,53000,104500,156500)[i].toDouble(),
            raisedDll = listOf(600,1000,2000,3000,5000)[i].toDouble(),
            raiseAt = Math.round(size*1.06).toDouble(), softDaily = true, lockOnRequest = true,
            intervalDays = 3.0, holdSeconds = 10.0, holdShare = 50.0)
        plan == "apex-eval" && i > 0 -> copy(strictConsistency = true, consistency = consistency ?: 50.0,
            minBalance = size+i*1000+600)
        plan == "fundednext-futures-rapid-pro" -> copy(cycleGoal = 500.0, intervalDays = 3.0)
        else -> this
    }
}

fun rulesFromPreset(firmId: String, planId: String, size: Double?): AccountRules {
    val plan = Presets.plan(firmId, planId)
    val s = plan?.sizes?.find { it.size == size }
    if (plan == null || s == null) return AccountRules(blankRules(size), blankRules(size))
    val f = s.funded
    val ddType = s.ddType ?: "eod"
    // Most trailing drawdowns stop at start + $100. Plans whose notes say the evaluation never locks keep trailing.
    val evalLocks = ddType != "static" && !NEVER_LOCKS.containsMatchIn((s.lock ?: "").trim())
    val fDd = if (planId=="pace-discipline") null else f?.dd ?: s.dd
    val fType = f?.ddType?.takeIf { it.isNotEmpty() } ?: s.ddType?.takeIf { it.isNotEmpty() }
    return AccountRules(
        eval = Rules(
            start = s.size, target = s.target, dd = s.dd, ddType = ddType,
            lockFloor = if (s.dd.set() && evalLocks) (s.lockFloor ?: s.size + 100) else null,
            dll = s.dll, consistency = s.consistency, minDays = s.minDays, maxContracts = s.maxContracts ?: "",
        ),
        funded = Rules(
            start = f?.start ?: s.size, target = null, dd = fDd, ddType = fType ?: "eod",
            lockFloor = if (f?.neverLocks == true) null else f?.lockFloor ?: if (fDd.set() && fType != "static") s.size + 100 else null,
            dll = f?.dll, consistency = f?.consistency, minDays = f?.payoutMinDays, winningDayMin = f?.winningDayMin,
            minPayout = f?.minPayout, payoutCap = f?.payoutCap, payoutPct = payoutPctFrom(f?.rules), maxPayouts = f?.maxPayouts,
            lifetimeCap = f?.lifetimeCap, split = f?.split ?: "", maxContracts = if (f?.reviewPayout == true) "" else s.maxContracts ?: "",
            reviewPayout = f?.reviewPayout == true, lockOnPayout = f?.lockOnPayout == true,
        ).guardDefaults(planId, s.size),
        price = s.price, resetFee = s.resetFee, activationFee = s.activationFee, planType = plan.type,
    )
}

private val PAYOUT_PCT = Regex("up to (\\d{1,3})\\s?% of (?:total |your )?(?:net )?profit", RegexOption.IGNORE_CASE)

/** "up to 50% of total profit" in a plan's payout notes: the share of profit you can take out per payout. */
fun payoutPctFrom(text: String?): Double? {
    val n = PAYOUT_PCT.find(text ?: "")?.groupValues?.get(1)?.toDouble()
    return if (n != null && n > 0 && n <= 100) n else null
}

/** Your side of the profit split, like 0.9 for "90/10". A blank split counts as all of it. */
fun splitShare(split: String?): Double {
    val n = Regex("^\\s*[+-]?(\\d+\\.?\\d*|\\.\\d+)").find((split ?: "").split("/")[0])?.value?.trim()?.toDoubleOrNull() ?: Double.NaN
    return if (n > 0 && n <= 100) n / 100 else 1.0
}

/** What a payout comes to from profit since the last one: gross after the firm's percent and cap, net after the split. */
fun payoutFigures(r: Rules, cyclePnl: Double): PayoutFigures {
    val pct = if (r.payoutPct.orZero() > 0) r.payoutPct!! / 100 else 1.0
    var gross = max(0.0, cyclePnl + r.balanceOffset) * pct
    r.lifetimeLeft?.let { gross = min(gross,it) }
    if (r.payoutCap.orZero() > 0) gross = min(gross, r.payoutCap!!)
    if (r.paceCents || r.lifetimeLeft != null) {
        gross = kotlin.math.floor(gross*100+1e-7)/100
        return PayoutFigures(gross, Math.round(gross * splitShare(r.split)*100)/100.0, pct)
    }
    return PayoutFigures(Math.round(gross).toDouble(), Math.round(gross * splitShare(r.split)).toDouble(), pct)
}

/** Whether a funded account meets its plan's payout rules. Plans with neither minimum days nor a minimum payout aren't judged. */
fun payoutEligible(r: Rules, cyclePnl: Double, winDays: Int): Boolean {
    if (r.reviewPayout || !(cyclePnl > 0) || (!r.minDays.set() && !r.minPayout.set())) return false
    if (r.minDays.set() && !(winDays >= r.minDays!!)) return false
    if (r.minPayout.set() && payoutFigures(r, cyclePnl).gross < r.minPayout!!) return false
    return true
}

fun shortSize(n: Double): String = if (n >= 1000) Math.round(n / 1000).toString() + "K" else jsNumber(n)

fun currentPhase(a: Account): String = when {
    a.firm == "personal" || a.status == "live" -> "live"
    a.status == "funded" || a.fundedAt.isNotEmpty() -> if (a.liveAt.isNotEmpty()) "live" else "funded"
    else -> "eval"
}

fun rulesFor(a: Account, phase: String = currentPhase(a)): Rules {
    val r = if (phase == "eval") a.rules.eval else a.rules.funded
    if (a.plan.isEmpty() || a.firm.isEmpty()) return r
    // Accounts set up before 0.7.2 copied two things wrong from the plan library. Repair the copy as it's read,
    // only where it still holds the old default, so rules you typed yourself are left alone.
    val fresh = rulesFromPreset(a.firm, a.plan, a.size)
    var out = r
    if (phase == "eval" && r.lockFloor != null && r.lockFloor == r.start.orZero() + 100 && fresh.eval.lockFloor == null && r.dd == fresh.eval.dd) out = out.copy(lockFloor = null)
    if (phase != "eval" && !out.hasPayoutPct) out = out.copy(payoutPct = fresh.funded.payoutPct, hasPayoutPct = true)
    return if (phase == "funded") out.guardDefaults(a.plan,a.size) else out
}

/** The day the current phase started; trades and payouts before it do not count toward its rules. */
fun phaseStart(a: Account): String {
    val phase = currentPhase(a)
    val base = when (phase) { "live" -> a.liveAt; "funded" -> a.fundedAt; else -> a.activatedAt }
    val resets = a.resets.filter { base.isEmpty() || it >= base }.sorted()
    return resets.lastOrNull() ?: base
}

fun tradesForAccount(a: Account, trades: List<Trade>) = trades.filter { it.account.isNotEmpty() && it.account == a.label }

/** Balance, drawdown floor, daily loss room, target progress and payout readiness, from closed trades. */
private fun paceSize(a:Account, pnl:Double, peakProfit:Double):String? {
    val micros = a.plan.startsWith("pace-labs-")
    val tiers = when(a.plan) {
        "pace-labs-drop-001" -> listOf(0 to 1,200 to 2,500 to 3,1000 to 4)
        "pace-labs-drop-002" -> listOf(0 to 2,500 to 5,1250 to 7,2500 to 10)
        "pace-flex-daily" -> when(a.size.toInt()) {
            25000 -> listOf(0 to 1,1100 to 2)
            50000 -> listOf(0 to 1,1050 to 2,2100 to 4)
            100000 -> listOf(0 to 1,1550 to 3,3100 to 6)
            150000 -> listOf(0 to 1,2300 to 5,4600 to 10)
            else -> return null
        }
        "pace-flex-c40","pace-flex-c50" -> when(a.size.toInt()) {
            25000 -> listOf(0 to 1,1500 to 2)
            50000 -> listOf(0 to 2,1500 to 3,2000 to 4)
            100000 -> listOf(0 to 3,1500 to 4,2000 to 5,3000 to 8)
            150000 -> listOf(0 to 3,1500 to 4,2000 to 5,3000 to 8,4500 to 12)
            else -> return null
        }
        else -> return null
    }
    val profit = max(0.0,if(micros) pnl else peakProfit)
    val n = tiers.last { it.first <= profit }.second
    val unit = if(n==1) "" else "s"
    return if(micros) "$n micro$unit" else "$n mini$unit / ${n*10} micros"
}

fun accountMetrics(a: Account, allTrades: List<Trade>, txns: List<Txn>, today: String): Metrics {
    val phase = currentPhase(a)
    val original = rulesFor(a, phase)
    val start = original.start.takeIf { it.set() || (original.reviewPayout && it == 0.0) } ?: a.size.takeIf { it != 0.0 } ?: 0.0
    val from = phaseStart(a)
    val trades = tradesForAccount(a, allTrades)
        .filter { from.isEmpty() || it.date >= from }
        .sortedBy { it.date + it.exitTime.ifEmpty { it.entryTime } }
    val payouts = txns.filter { it.accountId == a.id && it.type == "Payout" && !it.pending && (from.isEmpty() || it.date >= from) }.sortedBy { it.date }
    val capped = if (a.plan == "fundednext-futures-rapid-pro" && payouts.size >= 3 &&
        original.payoutCap == rulesFromPreset(a.firm,a.plan,a.size).funded.payoutCap) {
        original.copy(payoutCap = mapOf(25000 to 850.0,50000 to 1250.0,100000 to 2500.0)[a.size.toInt()] ?: original.payoutCap)
    } else original
    val base = if (phase == "funded" && a.plan in listOf("pace-instant", "tradeify-lightning")) {
        val instant = a.plan == "pace-instant"
        val auto = instant || a.purchasedAt > "2025-09-12"
        val uncertain = !instant && a.purchasedAt in listOf("", "2025-09-12") && capped.consistencySchedule in listOf("", "auto")
        val progressive = capped.consistencySchedule == "progressive"
        val tiered = progressive || (auto && capped.consistencySchedule != "fixed" && capped.consistency == 20.0)
        val goal = when (a.size.toInt()) {
            25000 -> if (instant || payouts.isNotEmpty()) 2000.0 else 1500.0
            50000 -> if (payouts.isEmpty()) 3000.0 else 2000.0
            100000 -> if (payouts.isEmpty()) 6000.0 else 3500.0
            150000 -> if (payouts.isEmpty()) 9000.0 else 4500.0
            else -> null
        }
        capped.copy(reviewPayout = capped.reviewPayout || uncertain,
            consistency = if (tiered) listOf(20.0,25.0,30.0)[min(2,payouts.size)] else capped.consistency,
            cycleGoal = capped.cycleGoal ?: if (auto || progressive) goal else null)
    } else capped
    val i = listOf(25000,50000,100000,150000).indexOf(a.size.toInt())
    val caps = if (phase!="funded" || i<0) null else when(a.plan) {
        "pace-standard" -> listOf(listOf(1000),listOf(1000,1500),listOf(1250,1750,2000),listOf(1500,2000,2500))[i]
        "pace-flex-c40","pace-flex-c50" -> listOf(listOf(1000),listOf(1000,1250),listOf(1250,1250,1500),listOf(1500,1750))[i]
        "pace-instant" -> listOf(listOf(1000),listOf(1000),listOf(1250,1250,1500),listOf(1500,1750))[i]
        else -> null
    }
    val r = if(caps != null && base.payoutCap == caps.first().toDouble())
        base.copy(payoutCap=caps[min(caps.lastIndex,payouts.size)].toDouble()) else base
    val lastPayout = payouts.lastOrNull()?.date ?: ""

    val days = LinkedHashMap<String, Double>()
    for (t in trades) days[t.date] = (days[t.date] ?: 0.0) + t.netPnl
    val dayList = days.entries.map { it.key to it.value }.sortedBy { it.first }

    val payments = txns.filter { it.accountId == a.id && it.type == "Payout" && (from.isEmpty() || it.date >= from) }
    val dd = r.dd.orZero()
    val limit = r.lockFloor
    var balance = start
    var peak = start
    var currentFloor = if (dd > 0) start - dd else null
    var lowestRoom = dd.takeIf { it > 0 }
    var floorHit = ""
    var dailyHit = false
    var dailyBreach: String? = null
    var locked = false
    var raised = false
    fun cents(v: Double) = Math.round(v * 100) / 100.0
    fun inspect(date: String) {
        val room = cents(balance - (currentFloor ?: return))
        lowestRoom = min(lowestRoom ?: room, room)
        if (room <= 0 && floorHit.isEmpty()) floorHit = date
    }
    fun trail() {
        peak = max(peak, balance)
        if (!locked && r.ddType != "static") currentFloor = currentFloor?.let { max(it, min(limit ?: Double.MAX_VALUE, cents(peak - dd))) }
    }
    val fills = trades.groupBy { it.date }
    val requests = if (!r.lockOnRequest) emptyList() else payments.filter {
        !it.pending && it.requestedAt.isNotEmpty() && it.requestedAt < it.date && it.requestedAt >= from
    }.map { it.copy(date = it.requestedAt, pending = true) }
    val paid = (payments + requests).groupBy { it.date }
    for (date in (fills.keys + paid.keys).sorted()) {
        val open = balance
        val dayLimit = if (raised) r.raisedDll else r.dll
        for (t in fills[date].orEmpty()) {
            balance = cents(balance + t.netPnl)
            if (r.ddType == "intraday") trail()
            if (dayLimit.set() && cents(balance-open) <= -dayLimit!!) {
                if (date == today) dailyHit = true
                if (a.plan=="pace-instant" && phase=="funded" && dailyBreach==null) dailyBreach = date
            }
            inspect(date)
        }
        if (date < today) {
            trail()
            if (r.raiseAt != null && r.raisedDll != null && balance >= r.raiseAt) raised = true
        }
        for (p in paid[date].orEmpty()) {
            if (dd > 0 && limit != null && (r.lockOnRequest || (!p.pending && r.lockOnPayout))) {
                locked = true
                currentFloor = limit
            }
            if (!p.pending) balance = cents(balance - p.amount)
        }
        inspect(date)
    }
    val floor = currentFloor
    val pnl = trades.sumOf { it.netPnl }
    val todayPnl = days[today] ?: 0.0
    val since = dayList.filter { lastPayout.isEmpty() || it.first > lastPayout }
    val cyclePnl = cents(since.sumOf { it.second })
    val offset = if (phase=="funded" && a.plan=="pace-flex-daily" && i>=0)
        balance-cyclePnl-listOf(26100,52100,103100,154600)[i] else 0.0
    val effective = if (phase!="eval" && a.firm=="pace") r.copy(balanceOffset=offset,
        paceCents = a.plan in listOf("pace-instant","pace-standard","pace-flex-c40","pace-flex-c50","pace-flex-daily"),
        lifetimeLeft=if (phase=="funded") r.lifetimeCap?.let { max(0.0,cents(it-payouts.sumOf { p->p.amount })) } else null) else r
    val perCycle = phase == "funded" && r.consistencyWindow != "phase"
    val bestDay = cents((if (perCycle) since else dayList).fold(0.0) { m,d -> max(m,d.second) })
    val basis = if (perCycle) cyclePnl else cents(pnl)
    val consistency = if (basis > 0 && bestDay > 0) bestDay / basis * 100 else null
    // A winning day is one at or above the firm's minimum, or any green day when the plan sets none.
    val winDays = if (r.winningDayMin.set()) since.count { it.second >= r.winningDayMin!! } else since.count { it.second > 0 }

    val room = floor?.let { balance - it }
    val dll = (if (raised) r.raisedDll else r.dll).takeIf { it.set() }
    val target = r.target.takeIf { it.set() }
    val minDays = r.minDays.takeIf { it.set() }
    val consistencyLimit = r.consistency.takeIf { it.set() }
    val consistent = consistencyLimit == null || consistency == null ||
        (if (r.strictConsistency) consistency < consistencyLimit else consistency <= consistencyLimit + 1e-10)
    val raw = if (consistencyLimit == null) 0.0 else bestDay * 100 / consistencyLimit
    fun up(n: Double) = kotlin.math.ceil(n*100 - 1e-7)/100
    val consistencyGoal = if (r.strictConsistency && raw > 0) (kotlin.math.floor(raw*100+1e-7)+1)/100 else up(raw)
    val goal = cents(maxOf(0.0, r.cycleGoal.orZero(),
        if (consistencyLimit != null && !perCycle && phase == "funded") consistencyGoal - cents(pnl-cyclePnl) else consistencyGoal,
        up(r.minPayout.orZero() / (if (r.payoutPct.set()) r.payoutPct!!/100 else 1.0) - offset),
        if (r.minBalance.set()) r.minBalance!!-balance+cyclePnl else 0.0))
    val remaining = cents(max(0.0,goal-cyclePnl))
    val pending = payments.any { it.pending }
    val exhausted = (r.maxPayouts.set() && payouts.size >= r.maxPayouts!!) ||
        (r.lifetimeCap.set() && payouts.sumOf { it.amount }+r.minPayout.orZero() > r.lifetimeCap!!)
    val cycle = trades.filter { it.date > lastPayout }
    val holds = cycle.map { t -> runCatching {
        java.time.Duration.between(java.time.Instant.parse(t.entryAt),java.time.Instant.parse(t.exitAt)).toMillis()
    }.getOrNull() }
    val timed = r.holdSeconds.set() && r.holdShare.set()
    val profit = cycle.sumOf { max(it.netPnl,0.0) }
    val unknown = timed && (cycle.isEmpty() || cycle.any { it.excluded || it.uncertainHold } || holds.any { it == null || it < 0 })
    val longTrades = if (!timed || unknown) emptyList() else cycle.filterIndexed { i,_ -> holds[i]!! > r.holdSeconds!!*1000 }
    val tooShort = timed && !unknown && (longTrades.size*100.0/cycle.size <= r.holdShare!! ||
        (profit > 0 && longTrades.sumOf { max(it.netPnl,0.0) }*100/profit <= r.holdShare))
    val cooling = r.intervalDays.set() && lastPayout.isNotEmpty() &&
        java.time.LocalDate.parse(lastPayout).plusDays(r.intervalDays!!.toLong()).toString() > today
    val blocked = pending || exhausted || remaining > 0 || cyclePnl <= 0 || !consistent || cooling || tooShort ||
        (r.minDays.set() && winDays < r.minDays!!) || (r.dailyProfitCap.set() && since.any { it.second > r.dailyProfitCap!! })
    val incomplete = r.reviewPayout || (r.intervalDays.set() && lastPayout.isEmpty()) || cycle.isEmpty() ||
        (!r.minDays.set() && !r.minBalance.set() && !r.minPayout.set()) || unknown || (timed && profit <= 0) ||
        (lastPayout.isNotEmpty() && days.containsKey(lastPayout))
    val guardState = when {
        phase != "funded" -> ""
        dailyBreach!=null -> "Check account-ending loss"
        floorHit.isNotEmpty() -> "Check drawdown"
        dailyHit -> if (r.softDaily) "Soft limit hit" else "Daily limit hit"
        exhausted -> "Payout limit reached"
        pending -> "Payout pending"
        blocked -> "Payout restricted"
        incomplete -> "Unverified"
        else -> ""
    }
    val guardLine = if (guardState.isEmpty() || pending || exhausted || remaining == 0.0) guardState else "${money(remaining)} to payout target"
    val hints = mutableListOf<Hint>()
    val m = Metrics(
        dailyBreach=dailyBreach, earnedContracts=if (phase=="funded" && a.firm=="pace") paceSize(a,pnl,peak-start) else null,
        phase = phase, rules = effective, start = start, from = from, trades = trades.count { !it.excluded }, pnl = pnl, balance = balance, floor = floor,
        room = room,
        roomPct = if (floor != null && dd != 0.0) ((balance - floor) / dd).coerceIn(0.0, 1.0) else null,
        lowestRoom = lowestRoom, todayPnl = todayPnl, dll = dll, dllRoom = dll?.let { if (dailyHit) 0.0 else it + min(0.0, todayPnl) },
        target = target, targetPct = target?.let { max(0.0, pnl / it) }, tradingDays = dayList.size, minDays = minDays,
        bestDay = bestDay, consistency = consistency, consistencyLimit = consistencyLimit,
        consistencyOk = consistent, floorHit = floorHit, dailyHit = dailyHit, guardLine = guardLine,
        cycleTarget = goal.takeIf { phase == "funded" },
        payouts = payouts.size, paidOut = payouts.sumOf { it.amount }, cyclePnl = cyclePnl, winDays = winDays,
        lastTrade = trades.lastOrNull()?.date ?: "", daily = dayList, hints = hints,
    )
    if (a.status in ACTIVE && m.room != null && m.room <= 0 && m.tradingDays > 0) hints += Hint("breach", "Balance is at or below the drawdown floor.")
    if (a.status == "eval" && m.target != null && floorHit.isEmpty() && !dailyHit && m.pnl >= m.target && (m.minDays == null || m.tradingDays >= m.minDays) && m.consistencyOk)
        hints += Hint("passed", "Profit target reached with the minimum days.")
    if (a.status == "funded" && guardLine.isEmpty() && payoutEligible(effective, cyclePnl, winDays)) hints += Hint("payout", "Looks eligible for a payout request.")
    if (a.status in ACTIVE && m.dllRoom != null && m.dllRoom <= m.dll!! * 0.25) hints += Hint("dll", "Close to today's daily loss limit.")
    return m
}

/** How close a funded account is to its next payout, from winning days and profit since the last one. */
fun payoutProgress(m: Metrics): Double? {
    if (m.phase != "funded" || m.rules.reviewPayout) return null
    val parts = mutableListOf<Double>()
    if (m.minDays != null) parts += m.winDays / m.minDays
    val goal = m.cycleTarget ?: m.rules.minPayout
    if (goal.set()) parts += max(0.0, m.cyclePnl) / goal!!
    if (parts.isEmpty()) return null
    return parts.min().coerceIn(0.0, 1.0)
}

/** Rules an active account is close to breaking, worst first. */
fun ruleWarnings(a: Account, m: Metrics): List<Warning> {
    if (a.status !in ACTIVE || a.status == "pending") return emptyList()
    val out = mutableListOf<Warning>()
    if (m.floorHit.isNotEmpty() && m.room.orZero() > 0) out += Warning("floor",3,"drawdown floor touched on "+m.floorHit+" · verify with firm",m.room)
    if (m.room != null && m.tradingDays > 0 && m.roomPct != null && m.roomPct <= 0.25)
        out += Warning(if (m.room <= 0) "breach" else "floor", if (m.room <= 0) 3 else 2, if (m.room <= 0) "at the drawdown floor" else "${dollars(m.room)} above the floor", m.room)
    if (m.dll != null && (m.dailyHit || m.todayPnl < 0) && m.dllRoom!! <= m.dll * 0.3)
        out += Warning("dll", if (m.dllRoom <= 0) 3 else 2, if (m.dllRoom <= 0) "daily loss limit hit" else "${dollars(m.dllRoom)} daily loss left", m.dllRoom)
    if (m.consistencyLimit != null && m.consistency != null && m.tradingDays > 1 && m.consistency >= m.consistencyLimit * 0.85)
        out += Warning("consistency", if (m.consistency > m.consistencyLimit) 2 else 1, "best day ${Math.round(m.consistency)}% of profit, cap ${jsNumber(m.consistencyLimit)}%", m.consistency)
    return out.sortedByDescending { it.level }
}

data class CashSummary(val spent: Double, val received: Double, val pending: Double, val net: Double)

fun cashSummary(txns: List<Txn>, accounts: List<Account>? = null): CashSummary {
    val ids = accounts?.map { it.id }?.toSet()
    var spent = 0.0; var received = 0.0; var pending = 0.0
    for (t in txns) {
        if (ids != null && t.accountId !in ids) continue
        if (t.pending) { if (t.type == "Payout") pending += t.amount; continue }
        if (t.type in INCOME) received += t.amount else spent += t.amount
    }
    return CashSummary(spent, received, pending, received - spent)
}

// ---------- reading the website's records (JSON from the Meta tab of the journal sheet) ----------

object Records {
    private fun JsonObject.d(k: String): Double? = (this[k] as? JsonPrimitive)?.let { p -> p.doubleOrNull ?: p.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }?.toDoubleOrNull() }
    private fun JsonObject.s(k: String): String = (this[k] as? JsonPrimitive)?.contentOrNull ?: ""
    private fun JsonObject.b(k: String): Boolean = (this[k] as? JsonPrimitive)?.let { it.contentOrNull == "true" || it.doubleOrNull?.let { n -> n != 0.0 } == true } ?: false

    fun rules(o: JsonObject?, size: Double): Rules {
        if (o == null) return blankRules(size)
        return Rules(
            start = o.d("start"), target = o.d("target"), dd = o.d("dd"), ddType = o.s("ddType").ifEmpty { "eod" }, lockFloor = o.d("lockFloor"),
            dll = o.d("dll"), consistency = o.d("consistency"), minDays = o.d("minDays"), winningDayMin = o.d("winningDayMin"),
            minBalance = o.d("minBalance"),
            intervalDays = o.d("intervalDays"),
            raisedDll = o.d("raisedDll"),
            raiseAt = o.d("raiseAt"),
            holdSeconds = o.d("holdSeconds"),
            holdShare = o.d("holdShare"),
            cycleGoal = o.d("cycleGoal"),
            dailyProfitCap = o.d("dailyProfitCap"),
            strictConsistency = o.b("strictConsistency"),
            softDaily = o.b("softDaily"),
            lockOnRequest = o.b("lockOnRequest"),
            minPayout = o.d("minPayout"), payoutCap = o.d("payoutCap"), payoutPct = o.d("payoutPct"), hasPayoutPct = o.containsKey("payoutPct"),
            consistencyWindow = o.s("consistencyWindow"), consistencySchedule = o.s("consistencySchedule"),
            hasGuard = listOf("holdSeconds","strictConsistency","cycleGoal").any { o.containsKey(it) },
            maxPayouts = o.d("maxPayouts"), lifetimeCap = o.d("lifetimeCap"), split = o.s("split"), maxContracts = o.s("maxContracts"),
            reviewPayout = o.b("reviewPayout"), lockOnPayout = o.b("lockOnPayout"),
        )
    }

    fun account(e: JsonElement): Account {
        val o = e.jsonObject
        val size = o.d("size") ?: 0.0
        val r = o["rules"] as? JsonObject
        val mk = o["mark"] as? JsonObject
        return Account(
            id = o.s("id"), firm = o.s("firm"), firmName = o.s("firmName"), plan = o.s("plan"), planName = o.s("planName"), size = size,
            label = o.s("label"), nickname = o.s("nickname"), status = o.s("status").ifEmpty { "pending" },
            purchasedAt = o.s("purchasedAt"), activatedAt = o.s("activatedAt"), passedAt = o.s("passedAt"), fundedAt = o.s("fundedAt"),
            liveAt = o.s("liveAt"), breachedAt = o.s("breachedAt"), closedAt = o.s("closedAt"),
            resets = (o["resets"] as? kotlinx.serialization.json.JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull } ?: emptyList(),
            rules = AccountRules(rules(r?.get("eval") as? JsonObject, size), rules(r?.get("funded") as? JsonObject, size)),
            mark = mk?.let { Mark(it.s("glyph").ifEmpty { null }, it.s("color").ifEmpty { null }, it.s("style").ifEmpty { null }) },
        )
    }

    fun trade(e: JsonElement): Trade {
        val o = e.jsonObject
        return Trade(o.s("id"), o.s("account"), o.s("date"), o.d("netPnl") ?: 0.0, o.s("entryTime"), o.s("exitTime"), o.s("entryAt"), o.s("exitAt"),
            excluded = o.s("excludeFromStats") in setOf("true","TRUE","1"),
            uncertainHold = o.d("netPnl") == null || listOf("entry","exit").any {
                (((o["legs"] as? JsonObject)?.get(it) as? kotlinx.serialization.json.JsonArray)?.size ?: 0) > 1
            })
    }

    fun txn(e: JsonElement): Txn {
        val o = e.jsonObject
        return Txn(o.s("id"), o.s("accountId"), o.s("type"), o.d("amount") ?: 0.0, o.s("date"), o.b("pending"), o.s("requestedAt"))
    }
}
