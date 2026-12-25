package dev.ethantam.floe

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.text.format.DateFormat
import org.json.JSONObject
import java.time.DayOfWeek
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Date
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

// Draws the Arctic widgets: an iceberg scene of their own, a dark wash for the words, white numbers and the
// app's rings (outer green: drawdown room, middle blue: target or payout threshold, inner orange: payout).
// Everything is laid out in dp, the same as the design previews, and drawn at the phone's own density.
object Draw {
    enum class Kind { ACCOUNTS, TODAY, PAYOUT }

    private const val INK = 0xFFFFFFFF.toInt()
    private const val SOFT = 0xD1EBF5FF.toInt()
    private const val DIM = 0x99E1EEFA.toInt()
    private const val GREEN = 0xFF6FF0B4.toInt()
    private const val BLUE = 0xFF8CC6FF.toInt()
    private const val ORANGE = 0xFFFFBE7A.toInt()
    private const val CORAL = 0xFFFF9C8A.toInt()
    private const val TRACK = 0x2EFFFFFF
    private const val WASH = 0x04101C
    private const val P = 16f

    private var medium: Typeface? = null
    private var semi: Typeface? = null
    private var display: Typeface? = null
    private val scenes = HashMap<Kind, Bitmap>()

    private fun fonts(ctx: Context) {
        if (medium != null) return
        val a = ctx.assets
        medium = runCatching { Typeface.createFromAsset(a, "fonts/Inter-Medium.otf") }.getOrDefault(Typeface.create("sans-serif-medium", Typeface.NORMAL))
        semi = runCatching { Typeface.createFromAsset(a, "fonts/Inter-SemiBold.otf") }.getOrDefault(Typeface.DEFAULT_BOLD)
        display = runCatching { Typeface.createFromAsset(a, "fonts/InterDisplay-SemiBold.otf") }.getOrDefault(semi)
    }

    private fun scene(ctx: Context, kind: Kind): Bitmap = scenes.getOrPut(kind) {
        val id = when (kind) {
            Kind.ACCOUNTS -> R.drawable.arctic_accounts
            Kind.TODAY -> R.drawable.arctic_today
            Kind.PAYOUT -> R.drawable.arctic_payout
        }
        BitmapFactory.decodeResource(ctx.resources, id, BitmapFactory.Options().apply { inScaled = false })
    }

    fun widget(ctx: Context, kind: Kind, snap: Snapshot?, w: Float, h: Float, scale: Float): Bitmap {
        fonts(ctx)
        val bmp = Bitmap.createBitmap(max(1, (w * scale).r()), max(1, (h * scale).r()), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.scale(scale, scale)
        val density = ctx.resources.displayMetrics.density
        val radius = if (Build.VERSION.SDK_INT >= 31) ctx.resources.getDimension(android.R.dimen.system_app_widget_background_radius) / density else 22f
        val shape = Path().apply { addRoundRect(RectF(0f, 0f, w, h), radius, radius, Path.Direction.CW) }
        c.save()
        c.clipPath(shape)
        background(ctx, c, kind, w, h)
        when (kind) {
            Kind.ACCOUNTS -> accounts(c, snap, w, h)
            Kind.TODAY -> today(ctx, c, snap, w, h)
            Kind.PAYOUT -> payout(c, snap, w, h)
        }
        c.restore()
        c.drawPath(shape, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 0.8f; color = 0x38FFFFFF })
        return bmp
    }

    fun describe(kind: Kind, snap: Snapshot?): String {
        if (snap == null) return "Floe. Open Floe once to fill this in."
        return when (kind) {
            Kind.TODAY -> {
                val t = snap.today
                if (snap.dayOver()) "Floe today: no trades yet" else "Floe today: ${t?.optString("text")}, ${t?.optString("sub")}"
            }
            Kind.ACCOUNTS -> "Floe accounts: " + snap.accounts.joinToString("; ") { "${it.optString("name")}, ${it.optString("line")}" }
            Kind.PAYOUT -> snap.payout?.let { "Floe next payout: ${it.optString("name")} ${it.optString("text")} ${it.optString("when")}" } ?: "Floe: no payout coming up"
        }
    }

    // ---------- background ----------

    private fun background(ctx: Context, c: Canvas, kind: Kind, w: Float, h: Float) {
        val img = scene(ctx, kind)
        // Cover: fill the widget and crop the rest, keeping the iceberg in view.
        val s = max(w / img.width, h / img.height)
        val sw = w / s
        val sh = h / s
        val fx = if (kind == Kind.PAYOUT) 0.3f else 0.7f
        val left = ((img.width - sw) * fx).r()
        val top = ((img.height - sh) * 0.5f).r()
        c.drawBitmap(img, Rect(left, top, (left + sw).r(), (top + sh).r()), RectF(0f, 0f, w, h), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        val wash = Paint()
        val a = { v: Float -> ((v * 255).r() shl 24) or WASH }
        wash.shader = if (kind == Kind.ACCOUNTS)
            LinearGradient(0f, 0f, w, 0f, intArrayOf(a(.62f), a(.30f), a(.18f)), floatArrayOf(0f, .55f, 1f), Shader.TileMode.CLAMP)
        else
            LinearGradient(0f, 0f, 0f, h, intArrayOf(a(.50f), a(.12f), a(.62f)), floatArrayOf(0f, .55f, 1f), Shader.TileMode.CLAMP)
        c.drawRect(0f, 0f, w, h, wash)
    }

    // ---------- the three widgets ----------

    private fun accounts(c: Canvas, snap: Snapshot?, w: Float, h: Float) {
        label(c, "Accounts", P, 24f)
        if (snap == null) return emptyNote(c, "Open Floe once to fill this in", w, h)
        val counts = snap.counts
        val care = counts?.optInt("care") ?: 0
        val pay = counts?.optInt("payout") ?: 0
        val active = counts?.optInt("active") ?: 0
        val head = listOfNotNull(if (care > 0) "$care at risk" else null, if (pay > 0) "$pay payout ready" else null)
            .ifEmpty { listOf(if (active == 1) "1 account" else "$active accounts") }.joinToString(" · ")
        text(c, head, w - P, 24f, 11f, SOFT, medium, Paint.Align.RIGHT, w - 2 * P - 70f)
        val list = snap.accounts
        if (list.isEmpty()) return emptyNote(c, "No active accounts", w, h)
        val rh = 41f
        val y0 = 40f
        val n = max(1, min(list.size, floor((h - y0 - 4f) / rh).toInt()))
        for (i in 0 until n) {
            val a = list[i]
            val y = y0 + i * rh
            if (i > 0) c.drawRect(P + 40f, y - 1f, w - P, y - 0.4f, fill(TRACK))
            tile(c, P, y + 6f, 28f, a.optString("glyph"), a.optString("color"))
            val tag = a.optString("tag").takeIf { it.isNotEmpty() }?.let { "·$it" } ?: ""
            val tagW = measure(tag, 12f, medium)
            val nameMax = w - P - 40f - 44f - tagW - 4f - P
            val nameW = text(c, a.optString("name"), P + 40f, y + 18f, 14f, INK, semi, Paint.Align.LEFT, nameMax)
            if (tag.isNotEmpty()) text(c, tag, P + 40f + nameW + 4f, y + 18f, 12f, DIM, medium)
            val tone = when (a.optString("tone")) { "risk" -> ORANGE; "pos" -> GREEN; else -> SOFT }
            text(c, a.optString("line"), P + 40f, y + 34f, 11.5f, tone, medium, Paint.Align.LEFT, w - P - 40f - 44f - P)
            rings(c, w - P - 15f, y + 20f, 30f, a.optD("room"), a.optD("mid"), a.optD("pay"))
        }
    }

    private fun today(ctx: Context, c: Canvas, snap: Snapshot?, w: Float, h: Float) {
        label(c, "Today", P, 24f)
        text(c, nyText(ctx, snap), w - P, 24f, 10.5f, SOFT, medium, Paint.Align.RIGHT, w - 2 * P - 44f)
        val over = snap?.dayOver() ?: false
        val t = snap?.today
        val pnl = if (over) 0 else t?.optInt("pnl") ?: 0
        val big = when {
            snap == null -> "—"
            over -> "$0"
            else -> t?.optString("text") ?: "$0"
        }
        val color = when { snap == null || pnl == 0 -> INK; pnl > 0 -> GREEN; else -> CORAL }
        fitText(c, big, P - 1f, 74f, 38f, color, display, w - 2 * P, -0.02f)
        val sub = when {
            snap == null -> "Open Floe once to fill this in"
            over -> "No trades yet"
            else -> t?.optString("sub") ?: ""
        }
        text(c, sub, P, 94f, 11.5f, SOFT, medium, Paint.Align.LEFT, w - 2 * P)
        if (h < 140f || snap == null) return
        val loss = snap.loss
        if (loss == null) {
            text(c, "Updated " + timeText(ctx, snap.at), P, h - 12f, 10f, DIM, medium, Paint.Align.LEFT, w - 2 * P)
            return
        }
        val limit = loss.optDouble("limit", 0.0)
        val pct = if (over) 1f else loss.optD("pct") ?: 0f
        val value = if (over) money(limit) else loss.optString("text")
        val base = h - 42f
        label(c, "Loss room", P, base)
        text(c, value, w - P, base, 12.5f, INK, semi, Paint.Align.RIGHT)
        val bw = w - 2 * P
        c.drawRoundRect(RectF(P, base + 10f, P + bw, base + 16f), 3f, 3f, fill(TRACK))
        if (pct > 0f) c.drawRoundRect(RectF(P, base + 10f, P + max(6f, bw * pct), base + 16f), 3f, 3f, fill(if (pct < 0.3f) ORANGE else GREEN))
        text(c, loss.optString("sub"), P, base + 30f, 10f, DIM, medium, Paint.Align.LEFT, bw)
    }

    private fun payout(c: Canvas, snap: Snapshot?, w: Float, h: Float) {
        label(c, "Next payout", P, 24f)
        if (snap == null) return emptyNote(c, "Open Floe once to fill this in", w, h)
        val p = snap.payout ?: return emptyNote(c, "No payout coming up", w, h)
        val roomy = h >= 150f
        val r = if (roomy) 42f else min(36f, (h - 40f) / 2f - 4f)
        val cx = w / 2f
        val cy = if (roomy) 84f else 34f + r + 4f
        ring(c, cx, cy, r, 8f, p.optD("pct") ?: 0f, ORANGE)
        val amount = p.optString("text").ifEmpty { "—" }
        fitText(c, amount, cx, cy + 3f, 19f, INK, display, 2f * r - 16f, -0.01f, Paint.Align.CENTER)
        val ready = p.optBoolean("ready")
        val inner = if (ready) "ready now" else "${((p.optD("pct") ?: 0f) * 100).r()}% there"
        text(c, inner, cx, cy + 18f, 10f, SOFT, medium, Paint.Align.CENTER, 2f * r - 14f)
        if (!roomy) return
        text(c, p.optString("name"), P, h - 22f, 12.5f, INK, semi, Paint.Align.LEFT, w - 2 * P)
        val more = if (ready) p.optString("then") else p.optString("when")
        text(c, more, P, h - 7f, 10f, DIM, medium, Paint.Align.LEFT, w - 2 * P)
    }

    // ---------- pieces ----------

    private fun label(c: Canvas, s: String, x: Float, y: Float) {
        text(c, s, x, y, 11f, DIM, semi)
    }

    private fun emptyNote(c: Canvas, s: String, w: Float, h: Float) {
        text(c, s, w / 2f, h / 2f + 8f, 12.5f, SOFT, medium, Paint.Align.CENTER, w - 2 * P)
    }

    private fun fill(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }

    private fun paint(size: Float, color: Int, face: Typeface?, align: Paint.Align, spacing: Float = 0f) =
        Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply {
            textSize = size
            this.color = color
            typeface = face
            textAlign = align
            letterSpacing = spacing
        }

    private fun measure(s: String, size: Float, face: Typeface?) = if (s.isEmpty()) 0f else paint(size, 0, face, Paint.Align.LEFT).measureText(s)

    /** Draws one line, cut with an ellipsis if it would pass maxW. Returns the width drawn. */
    private fun text(c: Canvas, s: String, x: Float, y: Float, size: Float, color: Int, face: Typeface?, align: Paint.Align = Paint.Align.LEFT, maxW: Float = Float.MAX_VALUE): Float {
        if (s.isEmpty()) return 0f
        val pt = paint(size, color, face, align)
        var out = s
        if (pt.measureText(out) > maxW) {
            while (out.length > 1 && pt.measureText("$out…") > maxW) out = out.dropLast(1)
            out = out.trimEnd() + "…"
        }
        c.drawText(out, x, y, pt)
        return pt.measureText(out)
    }

    /** Big numbers shrink to fit instead of being cut. */
    private fun fitText(c: Canvas, s: String, x: Float, y: Float, size: Float, color: Int, face: Typeface?, maxW: Float, spacing: Float, align: Paint.Align = Paint.Align.LEFT) {
        val pt = paint(size, color, face, align, spacing)
        val wNow = pt.measureText(s)
        if (wNow > maxW) pt.textSize = size * maxW / wNow
        c.drawText(s, x, y, pt)
    }

    private fun tile(c: Canvas, x: Float, y: Float, size: Float, glyph: String, colorHex: String) {
        val col = runCatching { android.graphics.Color.parseColor(colorHex) }.getOrDefault(0xFF475569.toInt())
        val box = RectF(x, y, x + size, y + size)
        c.drawRoundRect(box, size * .3f, size * .3f, fill((col and 0x00FFFFFF) or 0xE6000000.toInt()))
        c.drawRoundRect(RectF(x + .25f, y + .25f, x + size - .25f, y + size - .25f), size * .3f, size * .3f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = .5f; color = 0x59FFFFFF })
        val k = size / 24f * .62f
        val off = size * .19f
        val m = Matrix().apply { setScale(k, k); postTranslate(x + off, y + off) }
        val path = Path(Glyphs.path(glyph)).apply { transform(m) }
        c.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.1f * k
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
            color = INK
        })
    }

    private fun ring(c: Canvas, cx: Float, cy: Float, r: Float, sw: Float, pct: Float?, color: Int) {
        val track = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = sw; this.color = TRACK }
        c.drawCircle(cx, cy, r, track)
        val p = (pct ?: return).coerceIn(0f, 1f)
        if (p <= 0f) return
        val arc = Paint(track).apply { this.color = color; strokeCap = Paint.Cap.ROUND }
        if (p >= 0.999f) c.drawCircle(cx, cy, r, arc)
        else c.drawArc(RectF(cx - r, cy - r, cx + r, cy + r), -90f, 360f * p, false, arc)
    }

    private fun rings(c: Canvas, cx: Float, cy: Float, size: Float, room: Float?, mid: Float?, pay: Float?) {
        val sw = size * .11f
        val r1 = size / 2f - sw / 2f
        ring(c, cx, cy, r1, sw, room, GREEN)
        ring(c, cx, cy, r1 - sw * 1.35f, sw, mid, BLUE)
        ring(c, cx, cy, r1 - sw * 2.7f, sw, pay, ORANGE)
    }

    // ---------- words ----------

    private fun timeText(ctx: Context, at: Long): String = DateFormat.getTimeFormat(ctx).format(Date(at))

    /** "NY opens 10:30 PM" in your own time. Falls back to a plain weekday clock if the summary is old. */
    private fun nyText(ctx: Context, snap: Snapshot?): String {
        val now = System.currentTimeMillis()
        val ny = snap?.ny
        if (ny != null && ny.optLong("at") > now) {
            val open = ny.optBoolean("open")
            return (if (open) "NY closes " else "NY opens ") + timeText(ctx, ny.optLong("at"))
        }
        val zone = ZoneId.of("America/New_York")
        var t = ZonedDateTime.now(zone)
        val weekday = t.dayOfWeek != DayOfWeek.SATURDAY && t.dayOfWeek != DayOfWeek.SUNDAY
        val mins = t.hour * 60 + t.minute
        if (weekday && mins in 570 until 960) return "NY closes " + timeText(ctx, t.withHour(16).withMinute(0).toInstant().toEpochMilli())
        if (!weekday || mins >= 570) t = t.plusDays(1)
        while (t.dayOfWeek == DayOfWeek.SATURDAY || t.dayOfWeek == DayOfWeek.SUNDAY) t = t.plusDays(1)
        return "NY opens " + timeText(ctx, t.withHour(9).withMinute(30).withSecond(0).toInstant().toEpochMilli())
    }

    private fun money(v: Double): String = "$" + String.format(java.util.Locale.US, "%,d", Math.round(v))

    private fun JSONObject.optD(key: String): Float? = if (isNull(key) || !has(key)) null else optDouble(key).toFloat().takeIf { !it.isNaN() }
}
