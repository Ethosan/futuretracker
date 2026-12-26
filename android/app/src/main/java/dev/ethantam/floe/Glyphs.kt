package dev.ethantam.floe

import android.graphics.Path
import androidx.core.graphics.PathParser

// The account icons from the web app (src/app/marks.js), drawn on a 24 grid with a 2px stroke.
object Glyphs {
    private val data: Map<String, List<String>> = mapOf(
        "bolt" to listOf("M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"),
        "gauge" to listOf("M4.5 17a8 8 0 1 1 15 0", "M12 13.5l4-4.5", "M10.7 14a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z"),
        "diamond" to listOf("M7 4h10l4 5-9 11L3 9z", "M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"),
        "flame" to listOf("M12 21c-4 0-6.5-2.7-6.5-6.3 0-3.4 2.4-5.3 3.6-8.2.4 2 1.4 3.2 2.6 3.7C11.4 7 12.6 4.4 15 3c-.3 3 1.2 4.8 2.4 6.6.9 1.3 1.1 2.7 1.1 4.1 0 4.2-2.6 7.3-6.5 7.3z"),
        "target" to listOf("M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0z", "M7.5 12a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0z", "M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0z"),
        "rocket" to listOf("M14.5 4.5c2.6-1 4.6-1 5-.6.4.4.4 2.4-.6 5L13 15.5l-4.5-4.5z", "M8.5 11 5 11.5 3.5 14l4 1M13 15.5 12.5 19l2.5 1.5 1-4", "M8 16c-1.6.4-2.6 1.6-3 4 2.4-.4 3.6-1.4 4-3"),
        "mountain" to listOf("M2.5 19.5 9 8l3.5 6 2-3 7 8.5z", "M7.4 11 9 12.5 10.6 11"),
        "star" to listOf("m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"),
        "shield" to listOf("M12 3 19.5 6v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z", "m8.8 12 2.2 2.2 4.2-4.4"),
        "crown" to listOf("M3.5 8 8 12l4-7 4 7 4.5-4-1.8 10.5H5.3z", "M5.5 21h13"),
        "wave" to listOf("M2.5 9c2.4 0 2.4-2.5 4.8-2.5S9.7 9 12 9s2.4-2.5 4.8-2.5S19.2 9 21.5 9M2.5 15c2.4 0 2.4-2.5 4.8-2.5S9.7 15 12 15s2.4-2.5 4.8-2.5 2.4 2.5 4.7 2.5"),
        "chart" to listOf("M3.5 17.5 9 12l3.5 3.5 8-8", "M15 7.5h5.5V13"),
        "leaf" to listOf("M5 19c0-8 5-13.5 15-14-.5 10-6 15-14 15", "M5 19 13 11"),
        "coin" to listOf("M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0z", "M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2 0 2.8 5.8 1.5 5.8 4.4 0 1.2-1.2 2-2.9 2-1.3 0-2.5-.6-3-1.6M12 6v1.8M12 16.2V18"),
        "wallet" to listOf("M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3", "M6.5 8h11.5a2.5 2.5 0 0 1 2.5 2.5v6.5a2.5 2.5 0 0 1 -2.5 2.5h-11.5a2.5 2.5 0 0 1 -2.5 -2.5v-6.5a2.5 2.5 0 0 1 2.5 -2.5z", "M16.5 13.8h.01"),
        "flask" to listOf("M9.5 3.5h5M10.5 3.5V9l-5.2 8.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.7-2.9L13.5 9V3.5", "M7.6 14.5h8.8"),
        "firm" to listOf("M3.5 20.5h17M5 20.5V9.5L12 4l7 5.5v11", "M9 20.5v-6h6v6M9 11h.01M15 11h.01"),
    )
    private val cache = HashMap<String, Path>()

    fun path(name: String): Path = cache.getOrPut(name) {
        val p = Path()
        for (d in data[name] ?: data.getValue("firm")) p.addPath(PathParser.createPathFromPathData(d))
        p
    }
}
