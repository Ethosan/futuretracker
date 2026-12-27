// Chart.js, set up once with quiet defaults that follow light and dark.
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, BarController, BarElement } from "chart.js";
import { formatDate } from "../../intl.js";

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, BarController, BarElement);

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const charts = new WeakMap();

// "2026-05-11" reads as "May 11" on an axis; any other label stays as it is.
const shortDay = (l) => (/^\d{4}-\d\d-\d\d$/.test(l) ? formatDate(new Date(l + "T12:00:00"), "en-US", { month: "short", day: "numeric" }) : l);

function base() {
  Chart.defaults.font.family = css("--font");
  Chart.defaults.color = css("--text2");
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 300 },
    interaction: { mode: "index", intersect: false },
    plugins: { legend: { display: false }, tooltip: { displayColors: false } },
    scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 5, maxRotation: 0, autoSkipPadding: 18, callback(v) { return shortDay(this.getLabelForValue(v)); } }, border: { display: false } },
      y: { grid: { color: css("--sep") }, border: { display: false }, ticks: { maxTicksLimit: 5, callback: (v) => (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString() } },
    },
  };
}

export function lineChart(canvas, labels, values, floor = null, { r = false, bare = false } = {}) {
  charts.get(canvas)?.destroy();
  const up = (values.at(-1) ?? 0) >= (values[0] ?? 0);
  const color = css(up ? "--pos" : "--neg");
  const datasets = [
    { data: values, borderColor: color, backgroundColor: color + "22", fill: "start", tension: 0.25, pointRadius: 0, borderWidth: 2 },
  ];
  if (floor != null) datasets.push({ data: values.map(() => floor), borderColor: css("--neg"), borderDash: [4, 4], borderWidth: 1, pointRadius: 0, fill: false });
  let c;
  try {
    const options = base();
    if (r) options.scales.y.ticks.callback = (v) => Number(v).toFixed(1) + "R";
    // A quiet backdrop curve: no axes, no tooltips, nothing to tap.
    if (bare) {
      options.scales.x.display = false;
      options.scales.y.display = false;
      options.plugins.tooltip = { enabled: false };
      options.events = [];
      options.layout = { padding: { top: 6, bottom: 0 } };
      // Frost: the hero curve is always the accent blue; the number above it carries the colour.
      const blue = css("--accent") || color;
      datasets[0].borderColor = blue;
      datasets[0].backgroundColor = blue + "22";
      datasets[0].borderWidth = 2;
      datasets[0].tension = 0.35;
    }
    c = new Chart(canvas, { type: "line", data: { labels, datasets }, options });
  } catch {
    return null;
  }
  charts.set(canvas, c);
  return c;
}

export function barChart(canvas, labels, values) {
  charts.get(canvas)?.destroy();
  const pos = css("--pos"),
    neg = css("--neg");
  let c;
  try {
    c = new Chart(canvas, {
    type: "bar",
    data: { labels, datasets: [{ data: values, backgroundColor: values.map((v) => (v >= 0 ? pos : neg)), borderRadius: 4 }] },
    options: base(),
  });
  } catch {
    return null;
  }
  charts.set(canvas, c);
  return c;
}

const PALETTE = ["--blue", "--teal", "--amber", "--neg"];

// Several lines on one axis, for comparing accounts.
export function multiLine(canvas, labels, series, { money = true } = {}) {
  charts.get(canvas)?.destroy();
  const opts = base();
  opts.plugins.legend = { display: true, position: "bottom", labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } };
  if (!money) opts.scales.y.ticks.callback = (v) => Number(v).toFixed(1) + "R";
  let c;
  try {
    c = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: series.map((s, i) => {
          const color = css(PALETTE[i % PALETTE.length]) || css("--blue");
          return { label: s.label, data: s.values, borderColor: color, backgroundColor: color, tension: 0.25, pointRadius: 0, borderWidth: 2, spanGaps: true };
        }),
      },
      options: opts,
    });
  } catch {
    return null;
  }
  charts.set(canvas, c);
  return c;
}

// Money in and out by month, side by side.
export function inOutChart(canvas, labels, income, spend) {
  charts.get(canvas)?.destroy();
  const opts = base();
  opts.plugins.legend = { display: true, position: "bottom", labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } };
  let c;
  try {
    c = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          { label: "In", data: income, backgroundColor: css("--pos"), borderRadius: 4 },
          { label: "Out", data: spend, backgroundColor: css("--neg"), borderRadius: 4 },
        ],
      },
      options: opts,
    });
  } catch {
    return null;
  }
  charts.set(canvas, c);
  return c;
}

// The curve in R instead of dollars.
export const rLine = (canvas, labels, values) => lineChart(canvas, labels, values, null, { r: true });
