package dev.ethantam.floe.core

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.concurrent.ConcurrentHashMap

// The market clock, the same as the website's src/app/market.js: US market holidays worked out from their
// rules, CME's futures day (6 PM to 5 PM New York), and the New York stock session.
object Market {
    val NY: ZoneId = ZoneId.of("America/New_York")

    class Holidays(val cme: Set<String>, val nyse: Set<String>, val early: Map<String, String>, val names: Map<String, String>)

    data class DayPlan(
        val day: String,
        val name: String,
        val weekend: Boolean,
        val stocks: String,
        val stocksClose: Int,
        val futures: String,
        val futuresClose: Int,
    )

    data class Clock(val day: String, val mins: Int, val dow: Int)

    data class Session(val open: Boolean, val until: Instant)

    private val memo = ConcurrentHashMap<Int, Holidays>()

    private fun ymd(y: Int, m: Int, d: Int) = LocalDate.of(y, m, d).toString()

    /** 0 = Sunday ... 6 = Saturday, as in JavaScript. */
    private fun dow(d: LocalDate) = d.dayOfWeek.value % 7

    private fun nthWeekday(y: Int, m: Int, dow: Int, n: Int): String {
        val first = dow(LocalDate.of(y, m, 1))
        return ymd(y, m, 1 + ((dow - first + 7) % 7) + (n - 1) * 7)
    }

    private fun lastWeekday(y: Int, m: Int, dow: Int): String {
        val last = LocalDate.of(y, m, 1).plusMonths(1).minusDays(1)
        return last.minusDays(((dow(last) - dow + 7) % 7).toLong()).toString()
    }

    // A Saturday holiday is kept on Friday, a Sunday one on Monday.
    private fun observed(y: Int, m: Int, d: Int): String {
        val day = LocalDate.of(y, m, d)
        return when (dow(day)) {
            6 -> day.minusDays(1)
            0 -> day.plusDays(1)
            else -> day
        }.toString()
    }

    // Good Friday: two days before Easter Sunday (anonymous Gregorian algorithm).
    private fun goodFriday(y: Int): String {
        val a = y % 19; val b = y / 100; val c = y % 100; val d = b / 4; val e = b % 4
        val f = (b + 8) / 25; val g = (b - f + 1) / 3; val h = (19 * a + b - d - g + 15) % 30
        val i = c / 4; val k = c % 4; val l = (32 + 2 * e + 2 * i - h - k) % 7; val mm = (a + 11 * h + 22 * l) / 451
        val month = (h + l - 7 * mm + 114) / 31; val day = ((h + l - 7 * mm + 114) % 31) + 1
        return LocalDate.of(y, month, day).minusDays(2).toString()
    }

    fun holidays(y: Int): Holidays = memo.getOrPut(y) {
        // New Year's Day on a Saturday is not moved back into December.
        val ny = if (dow(LocalDate.of(y, 1, 1)) == 6) null else observed(y, 1, 1)
        val names = LinkedHashMap<String, String>()
        fun add(d: String?, n: String) { if (d != null) names[d] = n }
        add(ny, "New Year's Day"); add(goodFriday(y), "Good Friday"); add(observed(y, 12, 25), "Christmas")
        val cme = listOfNotNull(ny, goodFriday(y), observed(y, 12, 25))
        val other = listOf(
            nthWeekday(y, 1, 1, 3) to "Martin Luther King Jr. Day", nthWeekday(y, 2, 1, 3) to "Presidents' Day",
            lastWeekday(y, 5, 1) to "Memorial Day", observed(y, 6, 19) to "Juneteenth", observed(y, 7, 4) to "Independence Day",
            nthWeekday(y, 9, 1, 1) to "Labor Day", nthWeekday(y, 11, 4, 4) to "Thanksgiving",
        )
        for ((d, n) in other) add(d, n)
        val nyse = cme + other.map { it.first }
        // Early closes at 1 PM New York: the day after Thanksgiving, and July 3 and Christmas Eve when they fall Monday to Thursday.
        val early = LinkedHashMap<String, String>()
        early[LocalDate.parse(nthWeekday(y, 11, 4, 4)).plusDays(1).toString()] = "the day after Thanksgiving"
        for ((m, d, n) in listOf(Triple(7, 3, "the day before Independence Day"), Triple(12, 24, "Christmas Eve"))) {
            val w = dow(LocalDate.of(y, m, d))
            if (w in 1..4) early[ymd(y, m, d)] = n
        }
        Holidays(cme.toSet(), nyse.toSet(), early, names)
    }

    private fun hol(day: String) = holidays(day.substring(0, 4).toInt())
    fun cmeClosed(day: String) = day in hol(day).cme
    fun nyseClosed(day: String) = day in hol(day).nyse
    fun holidayName(day: String) = hol(day).names[day] ?: hol(day).early[day] ?: ""

    // How a New York calendar day trades. Times are minutes after midnight New York time.
    fun dayPlan(day: String): DayPlan {
        val w = dow(LocalDate.parse(day))
        val h = hol(day)
        val weekend = w == 0 || w == 6
        val plan = DayPlan(day, holidayName(day), weekend, "open", 960, "open", 1020)
        return when {
            weekend || day in h.cme -> plan.copy(stocks = "closed", futures = "closed")
            day in h.nyse -> plan.copy(stocks = "closed", futures = "short", futuresClose = 780)
            day in h.early -> plan.copy(stocks = "early", stocksClose = 780, futures = "short", futuresClose = 795)
            else -> plan
        }
    }

    fun addDays(day: String, n: Int): String = LocalDate.parse(day).plusDays(n.toLong()).toString()

    /** New York's wall clock at a moment. */
    fun nyClock(at: Instant): Clock {
        val z = at.atZone(NY)
        return Clock(z.toLocalDate().toString(), z.hour * 60 + z.minute, z.dayOfWeek.value % 7)
    }

    /** The futures trading day a moment belongs to: CME's day runs from 6 PM to 5 PM New York time. */
    fun sessionDay(at: Instant): String {
        val c = nyClock(at)
        return if (c.mins >= 18 * 60) addDays(c.day, 1) else c.day
    }

    /** "Today" for the journal: the futures session day, or the phone's own calendar day in device mode. */
    fun tradingToday(at: Instant, deviceDay: Boolean = false, zone: ZoneId = ZoneId.systemDefault()): String =
        if (deviceDay) at.atZone(zone).toLocalDate().toString() else sessionDay(at)

    /** The moment a New York time happens on a New York day, such as 6 PM on Jan 18. */
    fun nyTime(day: String, mins: Int): Instant =
        ZonedDateTime.of(LocalDate.parse(day), LocalTime.of(mins / 60, mins % 60), NY).toInstant()

    /** The New York stock session: counting down to 9:30, or the time left until the close. */
    fun nySession(at: Instant): Session {
        val c = nyClock(at)
        fun trades(day: String): Boolean {
            val w = dow(LocalDate.parse(day))
            return w in 1..5 && !nyseClosed(day)
        }
        val closeMins = dayPlan(c.day).stocksClose
        if (trades(c.day) && c.mins >= 570 && c.mins < closeMins) return Session(true, nyTime(c.day, closeMins))
        var day = c.day
        if (!trades(day) || c.mins >= 570) {
            do day = addDays(day, 1) while (!trades(day))
        }
        return Session(false, nyTime(day, 570))
    }

    /** A day the New York market trades (weekdays, not exchange holidays). */
    fun isTradingDay(day: String): Boolean {
        val w = LocalDate.parse(day).dayOfWeek
        return w != DayOfWeek.SATURDAY && w != DayOfWeek.SUNDAY && !nyseClosed(day)
    }

    /** The trading day that is n trading days after a day (n = 0 is the next one on or after it). */
    fun addTradingDays(day: String, n: Int): String {
        var d = day
        while (!isTradingDay(d)) d = addDays(d, 1)
        repeat(n) { do d = addDays(d, 1) while (!isTradingDay(d)) }
        return d
    }
}
