package dev.ethantam.floe

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import android.widget.RemoteViews
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// The three home screen widgets. Each is one picture drawn at the widget's size; a tap opens Floe.
abstract class FloeWidget(private val kind: Draw.Kind) : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        val snap = Snapshot.load(ctx)
        for (id in ids) draw(ctx, mgr, id, snap)
    }

    override fun onAppWidgetOptionsChanged(ctx: Context, mgr: AppWidgetManager, id: Int, options: Bundle) {
        draw(ctx, mgr, id, Snapshot.load(ctx))
    }

    private fun draw(ctx: Context, mgr: AppWidgetManager, id: Int, snap: Snapshot?) {
        val o = mgr.getAppWidgetOptions(id)
        val portrait = ctx.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
        val fallbackW = if (kind == Draw.Kind.ACCOUNTS) 352 else 170
        var wDp = (if (portrait) o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) else o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH)).takeIf { it > 0 } ?: fallbackW
        var hDp = (if (portrait) o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) else o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)).takeIf { it > 0 } ?: 170
        wDp = min(max(wDp, 100), 600)
        hDp = min(max(hDp, 100), 600)
        // Sharp at the phone's own density, but small enough for the home screen's picture limit.
        val density = ctx.resources.displayMetrics.density
        val scale = min(density, 1_400f / max(wDp, hDp))
        val bmp = Draw.widget(ctx, kind, snap, wDp.toFloat(), hDp.toFloat(), scale)

        val views = RemoteViews(ctx.packageName, R.layout.widget)
        views.setImageViewBitmap(R.id.picture, bmp)
        views.setContentDescription(R.id.picture, Draw.describe(kind, snap))
        val open = Intent(ctx, LauncherActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (kind == Draw.Kind.ACCOUNTS) open.putExtra(LauncherActivity.EXTRA_PATH, "#accounts")
        if (kind == Draw.Kind.PAYOUT) open.putExtra(LauncherActivity.EXTRA_PATH, "#money")
        val pi = PendingIntent.getActivity(ctx, kind.ordinal, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        views.setOnClickPendingIntent(R.id.picture, pi)
        mgr.updateAppWidget(id, views)
    }
}

class AccountsWidget : FloeWidget(Draw.Kind.ACCOUNTS)
class TodayWidget : FloeWidget(Draw.Kind.TODAY)
class PayoutWidget : FloeWidget(Draw.Kind.PAYOUT)

/** Fired once the trading day ends: redraw so "today" starts again. */
class DayTurnReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) = Snapshot.redrawAll(ctx)
}

internal fun Float.r() = roundToInt()
