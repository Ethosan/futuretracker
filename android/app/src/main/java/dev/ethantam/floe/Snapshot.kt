package dev.ethantam.floe

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import org.json.JSONObject

// The summary the Floe page sends (see src/app/widgets.js), kept on the phone until the next one.
class Snapshot(val json: JSONObject) {
    val at: Long get() = json.optLong("at")
    val dayEnds: Long get() = json.optLong("dayEnds")
    val today: JSONObject? get() = json.optJSONObject("today")
    val loss: JSONObject? get() = json.optJSONObject("loss")
    val counts: JSONObject? get() = json.optJSONObject("counts")
    val payout: JSONObject? get() = json.optJSONObject("payout")
    val ny: JSONObject? get() = json.optJSONObject("ny")
    val accounts: List<JSONObject>
        get() {
            val arr = json.optJSONArray("accounts") ?: return emptyList()
            return (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
        }

    /** True once the trading day this summary belongs to has ended. */
    fun dayOver(now: Long = System.currentTimeMillis()) = dayEnds in 1..now

    companion object {
        private const val PREFS = "floe_widgets"
        private const val KEY = "snapshot"

        fun load(ctx: Context): Snapshot? {
            val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null) ?: return null
            return parse(raw)
        }

        fun parse(raw: String): Snapshot? = try {
            val j = JSONObject(raw)
            if (j.optInt("v") == 1 && j.has("today")) Snapshot(j) else null
        } catch (e: Exception) {
            null
        }

        /** Keeps a summary from the page and redraws every widget. Anything that doesn't read as one is ignored. */
        fun save(ctx: Context, raw: String) {
            if (raw.length > 64_000) return
            val s = parse(raw) ?: return
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, raw).apply()
            redrawAll(ctx)
            scheduleDayTurn(ctx, s)
        }

        fun redrawAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            for (cls in listOf(AccountsWidget::class.java, TodayWidget::class.java, PayoutWidget::class.java)) {
                val ids = mgr.getAppWidgetIds(ComponentName(ctx, cls))
                if (ids.isNotEmpty()) ctx.sendBroadcast(Intent(ctx, cls).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
            }
        }

        // Wakes the widgets just after the trading day ends, so today's P&L starts again at zero. Inexact is fine.
        private fun scheduleDayTurn(ctx: Context, s: Snapshot) {
            if (s.dayEnds <= System.currentTimeMillis()) return
            val am = ctx.getSystemService(AlarmManager::class.java) ?: return
            val pi = PendingIntent.getBroadcast(ctx, 7, Intent(ctx, DayTurnReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            am.set(AlarmManager.RTC, s.dayEnds + 60_000, pi)
        }
    }
}
