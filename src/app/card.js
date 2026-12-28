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

function cover(c, img, x, y, size) {
  const edge = Math.min(img.width, img.height);
  c.drawImage(img, (img.width - edge) / 2, (img.height - edge) / 2, edge, edge, x, y, size, size);
}

export function paintCard(canvas, facts, { background, logo, avatar, name, shade }, phase = 0) {
  const c = canvas.getContext("2d");
  const scale = canvas.width / 1000;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.fillStyle = "#08172c";
  c.fillRect(0, 0, 1000, 1000);
  const zoom = 24 * (1 - Math.cos(phase * 2 * Math.PI));
  if (background) cover(c, background, -zoom, -zoom, 1000 + zoom * 2);
  const veil = c.createLinearGradient(0, 0, 0, 1000);
  veil.addColorStop(0, "rgba(3,12,30,.56)");
  veil.addColorStop(.32, "rgba(3,12,30,.08)");
  veil.addColorStop(.82, "rgba(3,12,30,.68)");
  c.fillStyle = veil;
  c.fillRect(0, 0, 1000, 1000);
  c.fillStyle = "rgba(4,10,25," + shade / 100 + ")";
  c.fillRect(0, 0, 1000, 1000);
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
  label(facts.symbol, 500, 90, 68, 700);
  label(facts.caption.toUpperCase(), 500, 155, 29, 500);
  const { entry, exit } = facts;
  if (entry !== null && exit !== null) {
    const delta = Math.sign(exit - entry) * 70;
    const start = 340 + delta, end = 340 - delta;
    c.strokeStyle = "#fff";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(210, start);
    c.lineTo(790, end);
    c.stroke();
    for (const [x, y, side] of [[210, start, "Entry"], [790, end, "Exit"]]) {
      c.beginPath();
      c.arc(x, y, 11, 0, Math.PI * 2);
      c.fillStyle = "#0e2440";
      c.fill();
      c.stroke();
      label(side, x, y - 42, 31);
    }
  }
  label(facts.pnl, 500, entry && exit ? 539 : 415, 126, 700, 915);
  const price = v => v === null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 8 });
  const metrics = [["Entry", price(entry)], ["Exit", price(exit)], ["Size", facts.size], ["Return / risk", facts.result]];
  metrics.forEach(([title, value], i) => {
    const x = 280 + i % 2 * 440, y = 648 + Math.floor(i / 2) * 103;
    label(title, x, y, 28, 500, 385, "#e4ecfa");
    label(value, x, y + 42, 39, 700, 395);
  });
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
  const width = Math.min(500, c.measureText(name).width);
  const left = 500 - (name ? 282 + width : 148) / 2;
  badge(logo, left + 26, "F");
  label("Floe", left + 107, 899, 36, 700);
  if (name) {
    label("×", left + 184, 898, 36, 400);
    badge(avatar, left + 244, Array.from(name)[0].toUpperCase());
    label(name, left + 282 + width / 2, 899, 36, 700, 500);
  }
  label("floe.ethantam.dev", 500, 957, 28, 500);
}
