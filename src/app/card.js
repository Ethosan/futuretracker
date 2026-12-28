import { drawChart } from "./candles.js";
import { motionScene } from "./card-motion.js";
import { rMultipleOf } from "../trade.js";
import { usd } from "./ui.js";

// Only these journal values travel into the renderer. No notes, account IDs or chart URLs.
export function cardFacts(t, demo) {
  const price = v => Number.isFinite(Number(v)) && Number(v) !== 0 ? Number(v) : null;
  const entry = price(t.entry), exit = price(t.exit);
  const r = rMultipleOf(t);
  return {
    symbol: t.instrument || "Trade",
    caption: [demo && "Demo", t._bt && "Backtest", t.dir, t.date].filter(Boolean).join("   ·   "),
    entry, exit,
    pnl: usd(t.netPnl),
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

function cover(c, img, x, y, size, height = size, position = .5) {
  const w = img.videoWidth || img.width, h = img.videoHeight || img.height;
  const zoom = Math.max(size / w, height / h);
  c.drawImage(img, (w-size/zoom)/2, (h-height/zoom)*position, size/zoom, height/zoom, x, y, size, height);
}

export function paintCard(canvas, facts, { background, logo, avatar, name, shade, motion, wide, art, position, recording }, phase = 0) {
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
  const zoom = art ? 0 : 24 * (1 - Math.cos(phase * 2 * Math.PI));
  if (motion != null) {
    c.save();
    c.scale(height/1000,height/1000);
    motionScene(c, motion, phase, width*1000/height);
    c.restore();
  }
  else if (background) cover(c, background, -zoom, -zoom, width + zoom * 2, height + zoom * 2, position);
  if (art && phase) {
    // Keep the painting fixed. Only flecks of light move in the foreground.
    c.save();
    c.fillStyle = "#ffe3a9";
    for (let i = 1; i <= 160; i++) {
      const angle = phase * Math.PI * 2 + i;
      const x = i * 137.51 % width + 32 * Math.sin(angle);
      const y = ((i * 83.1 - phase * height) % height + height) % height;
      c.globalAlpha = .8 * Math.sin(y * Math.PI / height) ** 2;
      c.beginPath();
      c.arc(x, y, 1 + i % 4, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  const veil = c.createLinearGradient(0, 0, 0, height);
  veil.addColorStop(0, "rgba(3,12,30,.56)");
  veil.addColorStop(.32, "rgba(3,12,30,.08)");
  veil.addColorStop(.82, "rgba(3,12,30,.68)");
  c.fillStyle = veil;
  c.fillRect(0, 0, width, height);
  c.fillStyle = "rgba(4,10,25," + shade / 100 + ")";
  c.fillRect(0, 0, width, height);
  if (art && wide) {
    const contrast = c.createLinearGradient(0,0,900,0);
    contrast.addColorStop(0,"rgba(4,10,25,.42)");
    contrast.addColorStop(1,"rgba(4,10,25,0)");
    c.fillStyle = contrast;
    c.fillRect(0,0,900,1000);
  }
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
  const { entry, exit, chart } = facts;
  if (wide) {
    label(facts.symbol, 391, 130, 84, 700, 665);
    label(facts.caption.toUpperCase(), 391, 216, 41, 600, 675);
    c.fillStyle = facts.pnl.includes("−") ? "#ff8596" : "#53f9c5";
    c.fillRect(0, 280, 790, 157);
    font(113, 800);
    c.fillStyle = "#041521";
    c.fillText(facts.pnl, 391, 364, 695);
    if (chart) drawChart(c, chart, facts, 882, 238, 803, 518);
  } else {
    label(facts.symbol, 500, 90, 68, 700);
    label(facts.caption.toUpperCase(), 500, 155, 29, 500);
    if (chart) drawChart(c, chart, facts, 82, 239, 836, 170);
    label(facts.pnl, 500, chart ? 539 : 395, 126, 700, 915);
  }
  if (chart) label(chart.minutes + "m", wide ? 1655 : 870, wide ? 143 : 153, 26, 600, 100);
  const price = v => v === null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 8 });
  const metrics = [["Entry", price(entry)], ["Exit", price(exit)], ["Size", facts.size], ["Return / risk", facts.result]];
  metrics.forEach(([title, value], i) => {
    const x = wide ? 210 + i % 2 * 370 : 280 + i % 2 * 440;
    const y = (wide ? 530 : chart ? 648 : 570) + Math.floor(i / 2) * (wide ? 137 : 103);
    label(title, x, y, wide ? 41 : 28, 500, 345, "#e4ecfa");
    label(value, x, y + (wide ? 55 : 42), wide ? 53 : 39, 700, wide ? 338 : 395);
  });
  if (wide) {
    c.translate(400, 867);
    c.scale(1.28, 1.28);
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
  label("floe.ethantam.dev", 500, 957, wide ? 34 : 28, 500);
  c.restore();
}
