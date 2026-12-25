// Chart.js, set up once with quiet defaults that follow light and dark.
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, BarController, BarElement } from "chart.js";

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, BarController, BarElement);

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const charts = new WeakMap();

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
      x: { grid: { display: false }, ticks: { maxTicksLimit: 6, maxRotation: 0 }, border: { display: false } },
      y: { grid: { color: css("--sep") }, border: { display: false }, ticks: { maxTicksLimit: 5, callback: (v) => "$" + Number(v).toLocaleString() } },
    },
  };
}

export function lineChart(canvas, labels, values, floor = null) {
  charts.get(canvas)?.destroy();
  const up = (values.at(-1) ?? 0) >= (values[0] ?? 0);
  const color = css(up ? "--pos" : "--neg");
  const datasets = [
    { data: values, borderColor: color, backgroundColor: color + "22", fill: "start", tension: 0.25, pointRadius: 0, borderWidth: 2 },
  ];
  if (floor != null) datasets.push({ data: values.map(() => floor), borderColor: css("--neg"), borderDash: [4, 4], borderWidth: 1, pointRadius: 0, fill: false });
  let c;
  try {
    c = new Chart(canvas, { type: "line", data: { labels, datasets }, options: base() });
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
