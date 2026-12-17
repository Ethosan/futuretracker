import { money, posNeg } from "../format.js";
import { summarize } from "../stats.js";

export function performancePanel(trades) {
  if (!trades.length) return "";
  const s = summarize(trades);
  const factor = s.profitFactor;
  const rate = s.winRate.toFixed(1);
  const flat = s.total - s.decided;
  const values = trades.map((t) => t.netPnl);
  const figure = (n) =>
    n == null ? "—" : '<span class="' + posNeg(n) + '">' + money(n) + "</span>";
  const stats = [
    ["Closed trades", s.total],
    ["Win rate", rate + "%"],
    ["Average win", figure(s.wins ? s.avgWin : null)],
    ["Average loss", figure(s.losses ? s.avgLoss : null)],
    [
      "Profit factor",
      factor == null ? "—" : factor === Infinity ? "∞" : factor.toFixed(2),
    ],
    ["Expectancy", figure(s.avg)],
    ["Best trade", figure(values.reduce((a, b) => Math.max(a, b)))],
    ["Worst trade", figure(values.reduce((a, b) => Math.min(a, b)))],
  ];
  return `<section class="panel performance">
    <header><h2>Performance</h2><span>Monthly · Journal P&amp;L</span></header>
    <div class="performance-body">
      <div class="win-mix">
        <div class="win-ring" style="--rate:${s.winRate}%;--decided:${(s.decided / s.total) * 100}%"><b>${rate}%</b>Win rate</div>
        <div><span class="pos">${s.wins}W</span> · <span class="neg">${s.losses}L</span>${flat ? " · " + flat + " BE" : ""}</div>
      </div>
      <dl>${stats.map(([key, value]) => "<div><dt>" + key + "</dt><dd>" + value + "</dd></div>").join("")}</dl>
    </div>
  </section>`;
}

export function dayRecap(date, days, dates) {
  const selected = days[date];
  const count = (test) => dates.filter((d) => test(days[d].pnl)).length;
  return `<small>${date}</small>
    <h2>Session recap</h2>
    <strong class="${posNeg(selected.pnl)}">${money(selected.pnl)}</strong>
    <div>Closed trades <b>${selected.trades}</b></div>
    <div>Win rate <b>${((100 * selected.wins) / selected.trades).toFixed(1)}%</b></div>
    <button class="btn btn-primary" data-review="${date}">Review day ↗</button>
    <hr>
    <h2>This month</h2>
    <div>Active days <b>${dates.length}</b></div>
    <div>Winning days <b class="pos">${count((v) => v > 0)}</b></div>
    <div>Losing days <b class="neg">${count((v) => v < 0)}</b></div>`;
}
