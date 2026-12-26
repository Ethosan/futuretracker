package dev.ethantam.floe.core

import java.math.BigDecimal
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

// Number and date words, written the way the website writes them (src/app/ui.js).

/** A number as JavaScript prints it: 100 not 100.0. */
fun jsNumber(n: Double): String =
    if (n == Math.rint(n) && kotlin.math.abs(n) < 1e15) n.toLong().toString() else BigDecimal(n.toString()).stripTrailingZeros().toPlainString()

/** "$1,250" with no sign, like `$${Math.round(x).toLocaleString("en-US")}`. */
fun dollars(v: Double): String = "$" + String.format(Locale.US, "%,d", Math.round(v))

/** Whole dollars; a million and up reads as $1.14M. A loss gets a true minus sign, a gain a plus when asked. */
fun money(v: Double, sign: Boolean = false): String {
    val n = if (v.isNaN()) 0.0 else v
    val a = kotlin.math.abs(n)
    val s = if (a >= 1e6) {
        val digits = if (a >= 1e7) 1 else 2
        BigDecimal(a / 1e6).setScale(digits, java.math.RoundingMode.HALF_UP).toPlainString().trimEnd('0').trimEnd('.') + "M"
    } else String.format(Locale.US, "%,d", Math.round(a))
    val r = Math.round(n)
    return (if (r < 0) "\u2212" else if (sign && r > 0) "+" else "") + "$" + s
}

fun cls(v: Double): String = if (v > 0) "pos" else if (v < 0) "neg" else ""

/** "Mon, Dec 28", with the year added when it isn't this year. */
fun niceDate(iso: String, thisYear: Int = LocalDate.now().year): String {
    if (iso.isEmpty()) return ""
    val d = LocalDate.parse(iso)
    val base = "${d.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US)}, ${d.month.getDisplayName(TextStyle.SHORT, Locale.US)} ${d.dayOfMonth}"
    return if (d.year == thisYear) base else "$base, ${d.year}"
}

fun plusDays(day: String, n: Int): String = LocalDate.parse(day).plusDays(n.toLong()).toString()
