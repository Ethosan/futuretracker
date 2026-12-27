package dev.ethantam.floe.core

// Account and firm marks (a small rounded tile with an icon), as in src/app/marks.js. Pictures stay in the app.

object Marks {
    val COLORS = linkedMapOf(
        "green" to "#13a85b", "blue" to "#2563eb", "sky" to "#0284c7", "teal" to "#0e9f9a", "amber" to "#d98a06",
        "coral" to "#e4603b", "rose" to "#e11d48", "slate" to "#475569", "ink" to "#111827",
    )
    val GLYPHS = setOf("bolt", "gauge", "diamond", "flame", "target", "rocket", "mountain", "star", "shield", "crown", "wave", "chart", "leaf", "coin", "wallet", "flask", "firm")
    private val DEFAULTS = mapOf(
        "tradeify" to ("bolt" to "green"), "pace" to ("gauge" to "blue"), "lucid" to ("diamond" to "teal"),
        "topstep" to ("star" to "ink"), "apex" to ("mountain" to "blue"), "tpt" to ("target" to "green"),
        "mffu" to ("chart" to "teal"), "ftmo" to ("shield" to "ink"), "the5ers" to ("crown" to "green"),
        "fundednext" to ("rocket" to "sky"), "fundingpips" to ("wave" to "blue"), "breakout" to ("flame" to "ink"),
        "personal" to ("wallet" to "slate"), "paper" to ("flask" to "slate"),
    )

    /** A logo record from the journal: own icon or colour for an account ("acc") or a firm ("firm"). */
    data class Logo(val id: String, val glyph: String? = null, val color: String? = null, val hasImage: Boolean = false)

    data class Look(val glyph: String, val color: String, val hex: String)

    private fun hash(s: String): Long = s.fold(7L) { h, c -> (h * 31 + c.code) and 0xFFFFFFFFL }

    fun firmKey(a: Account): String {
        if (a.firm.isNotEmpty() && a.firm != "other") return a.firm
        val name = a.firmName.ifEmpty { "Other" }.trim().lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')
        return "n-" + name.ifEmpty { "other" }
    }

    fun firmDefault(key: String): Pair<String, String> {
        DEFAULTS[key]?.let { return it }
        val names = COLORS.keys.filter { it != "ink" }
        return "firm" to names[(hash(key) % names.size).toInt()]
    }

    fun markFor(a: Account, logos: List<Logo> = emptyList()): Look {
        val byId = logos.associateBy { it.id }
        val fk = firmKey(a)
        val own = byId["logo_acc_${a.id}"]
        val firm = byId["logo_firm_$fk"]
        val base = firmDefault(fk)
        val glyph = (own?.glyph ?: a.mark?.glyph ?: firm?.glyph ?: base.first).takeIf { it in GLYPHS } ?: base.first
        val color = (own?.color ?: a.mark?.color ?: firm?.color ?: base.second).takeIf { it in COLORS } ?: base.second
        return Look(glyph, color, COLORS.getValue(color))
    }
}
