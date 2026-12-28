import { drawChart } from "./candles.js";
import { motionScene } from "./card-motion.js";
import { countsAsTrade, rMultipleOf } from "../trade.js";
import { usd } from "./ui.js";

// Only these journal values travel into the renderer. No notes, account IDs or chart URLs.
export function cardFacts(t, demo) {
  const price = v => Number.isFinite(Number(v)) && Number(v) !== 0 ? Number(v) : null;
  const entry = price(t.entry), exit = price(t.exit);
  const r = rMultipleOf(t);
  return {
    symbol: t.instrument || "Trade",
    caption: [demo && "Demo", t._bt && "Backtest", !countsAsTrade(t) && "P&L only", t.dir, t.date].filter(Boolean).join("   ·   "),
    entry, exit,
    pnl: t.netPnl == null || t.netPnl === "" || !Number.isFinite(Number(t.netPnl)) ? "—" : usd(t.netPnl),
    size: t.contracts ? t.contracts + (Number(t.contracts) === 1 ? " contract" : " contracts") : "—",
    result: Number.isFinite(r) ? (r > 0 ? "+" : "") + r.toFixed(2) + "R" : "—",
  };
}

export const scenes = [
  ["Solstice", "#30244f", "#f99769", "#ffedaf"],
  ["Blue hour", "#061335", "#5376bb", "#d1edff"],
  ["Lagoon", "#022b42", "#39b9ac", "#f6fbda"],
];

// Draw once at export resolution. Seeded ridgelines keep the thumbnail and full card aligned.
export function landscape(index, width) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = width;
  const c = canvas.getContext("2d");
  c.scale(width / 1000, width / 1000);
  const [, dark, sky, sun] = scenes[index];
  const g = c.createLinearGradient(0, 0, 0, 1000);
  g.addColorStop(0, dark);
  g.addColorStop(.48, sky);
  g.addColorStop(1, dark);
  c.fillStyle = g;
  c.fillRect(0, 0, 1000, 1000);
  let seed = index + 9;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  c.fillStyle = sun;
  for (let i = 0; i < 700; i++) {
    c.globalAlpha = rand() * .8;
    c.fillRect(rand() * 1000, rand() * 320, rand() * 2, 1.5);
  }
  c.globalAlpha = 1;
  const x = [740, 210, 625][index];
  c.beginPath();
  c.arc(x, 315, 82, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = dark;
  for (let layer = 0; layer < 7; layer++) {
    c.globalAlpha = .27 + layer * .115;
    c.beginPath();
    c.moveTo(0, 1000);
    const phase = rand() * 7;
    let noise = 0;
    for (let j = 0; j <= 2000; j++) {
      noise = noise * .985 + (rand() - .5) * 6;
      const y = 430 + layer * 65 + 73 * Math.sin(j / 320 + phase) + 24 * Math.sin(j / 85 + phase) + noise;
      c.lineTo(j / 2, y);
    }
    c.lineTo(1000, 1000);
    c.fill();
  }
  return canvas;
}

function cover(c, img, x, y, size, height = size, position = .5, horizontal = .5) {
  const w = img.videoWidth || img.width, h = img.videoHeight || img.height;
  const zoom = Math.max(size / w, height / h);
  c.drawImage(img, (w-size/zoom)*horizontal, (h-height/zoom)*position, size/zoom, height/zoom, x, y, size, height);
}

export function paintCard(canvas, facts, { background, logo, avatar, name, shade, motion, wide, position, horizontal, flip, layout, hideMoney, recording }, phase = 0) {
  const c = canvas.getContext("2d");
  const scale = Math.min(canvas.width, canvas.height) / 1000;
  const height = canvas.height / scale;

  const width = canvas.width / scale;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, width, height);
  c.save();
  if (!wide) {
    // Video players generally flatten alpha. Use a consistent matte in clips.
    if (recording) {
      c.fillStyle = "#080e18";
      c.fillRect(0, 0, width, height);
    }
    c.beginPath();
    c.roundRect(0, 0, width, height, 67);
    c.clip();
  }
  c.fillStyle = "#08172c";
  c.fillRect(0, 0, width, height);
  const chart = layout === "Art" || hideMoney ? null : facts.chart;
  const right = wide && flip;
  const offset = right ? width - 800 : 0;
  const artWidth = wide && !chart ? width - 700 : width;
  const artHeight = wide || chart ? height : 660;
  if (motion != null) motionScene(c, motion, phase, width);
  else if (background) cover(c, background, right ? 0 : width - artWidth, 0, artWidth, artHeight, position, horizontal);
  const veil = wide
    ? c.createLinearGradient(right ? width : 0, 0, right ? 0 : width, 0)
    : c.createLinearGradient(0, 0, 0, height);
  if (wide) {
    veil.addColorStop(0, "#06101efc");
    veil.addColorStop(.4, "#06101efa");
    veil.addColorStop(.62, "#06101e00");
  } else {
    veil.addColorStop(0, "#06101ecc");
    veil.addColorStop(.25, "#06101e00");
    veil.addColorStop(.44, "#06101e00");
    veil.addColorStop(.66, "#06101efc");
  }
  c.fillStyle = veil;
  c.fillRect(0, 0, width, height);
  c.fillStyle = "rgba(4,10,25," + shade / 100 + ")";
  c.fillRect(0, 0, width, height);
  c.textBaseline = "middle";
  const font = (size, weight) => c.font = weight + " " + size + "px Arial, sans-serif";
  function label(text, x, y, size, weight = 600, max = 840, color = "#fff") {
    font(size, weight);
    c.fillStyle = color;
    c.textAlign = "center";
    c.shadowColor = "#04112388";
    c.shadowBlur = 6 * scale;
    c.fillText(text, x, y, max);
    c.shadowBlur = 0;
  }
  const { entry, exit } = facts;
  const pnl = hideMoney ? "PRIVATE" : facts.pnl;
  const accent = hideMoney || !/[1-9]/.test(pnl) ? "#ecf2ff" : pnl.includes("−") ? "#ff8596" : "#53f9c5";
  if (chart) {
    const x = wide ? right ? 92 : 882 : 82;
    drawChart(c, chart, facts, x, wide ? 238 : 226, wide ? 803 : 836, wide ? 518 : 188);
    if (wide) label(chart.minutes + "m", x + 400, 130, 44);
  }
  c.translate(offset, 0);
  const center = wide ? 400 : 500;
  label(facts.symbol, center, wide ? 122 : 78, wide ? 94 : 68, 700, 700);
  label(facts.caption.toUpperCase(), center, wide ? 214 : 142, wide ? 46 : 34, 600, 745);
  c.fillStyle = accent;
  c.fillRect(0, wide ? 278 : 504, wide ? 800 : 1000, wide ? 158 : 126);
  label(pnl, center, wide ? 363 : 572, wide ? 116 : 105, 800, wide ? 730 : 900, "#041521");
  const price = v => v === null || hideMoney ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 8 });
  const metrics = facts.metrics || [["Entry", price(entry)], ["Exit", price(exit)], ["Size", hideMoney ? "—" : facts.size], ["Realized R", facts.result]];
  metrics.forEach(([title, value], i) => {
    const x = wide ? 214 + i % 2 * 370 : 275 + i % 2 * 450;
    const y = (wide ? 526 : 672) + Math.floor(i / 2) * (wide ? 140 : 99);
    label(title, x, y, wide ? 44 : 32, 500, 345, "#bdd2e6");
    label(value, x, y + (wide ? 57 : 42), wide ? 56 : 43, 700, wide ? 350 : 406);
  });
  if (wide) {
    c.translate(400, 857);
    c.scale(1.3, 1.3);
    c.translate(-500, -897);
  }
  function badge(img, x, initial) {
    c.save();
    c.beginPath();
    c.arc(x, 897, 26, 0, 2 * Math.PI);
    c.clip();
    if (img) cover(c, img, x - 26, 871, 52);
    else {
      c.fillStyle = "#3464cf";
      c.fillRect(x - 26, 871, 52, 52);
      label(initial, x, 898, 30);
    }
    c.restore();
  }
  font(36, 700);
  const nameWidth = Math.min(wide ? 305 : 500, c.measureText(name).width);
  const left = 500 - (name ? 282 + nameWidth : 148) / 2;
  badge(logo, left + 26, "F");
  label("Floe", left + 107, 899, 36, 700);
  if (name) {
    label("×", left + 184, 898, 36, 400);
    badge(avatar, left + 244, Array.from(name)[0].toUpperCase());
    label(name, left + 282 + nameWidth / 2, 899, 36, 700, wide ? 305 : 500);
  }
  label("floejournal.com", 500, 957, wide ? 34 : 28, 500);
  c.restore();
}
