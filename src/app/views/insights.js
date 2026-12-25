// Insights: headline numbers, equity curve, and a breakdown by any dimension, all on the current filter.
import { app } from "../store.js";
import { applyFilters, breakdown, DIMENSIONS, kpis, dailySeries, isGamble } from "../analytics.js";
import { summarize, mistakeCost } from "../../stats.js";
import { esc, usd, usd0, cls, pct, niceDate } from "../ui.js";
import { filterBar } from "./journal.js";
import { lineChart, barChart } from "./charts.js";

let dim = "hour";
let view = "curve";

export function renderInsights(root) {
  const list = applyFilters(app.enriched, app.filters);
  const k = kpis(list);
  const rows = breakdown(list, dim);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  const g = list.filter(isGamble);
  const ng = list.filter((t) => !isGamble(t));
  const gs = summarize(g);
  const ngs = summarize(ng);
  const mc = mistakeCost(list.map((t) => ({ ...t, mistake: (t.mistake || "").split(" | ")[0] })));
  const best = rows.filter((r) => r.n >= 3).sort((a, b) => b.avg - a.avg)[0];
  const worst = rows.filter((r) => r.n >= 3).sort((a, b) => a.avg - b.avg)[0];

  root.innerHTML = `
    <div class="topbar"><div><h1>Insights</h1><div class="sub">${list.length} trades over ${k.days} days</div></div></div>
    ${filterBar()}
    ${list.length ? `
    <div class="grid four" style="margin-top:6px">
      ${stat("Net P&L", `<span class="${cls(k.net)}">${usd(k.net, { cents: false })}</span>`, `${usd(k.avg)} per trade`)}
      ${stat("Win rate", pct(k.winRate), `${k.wins} W · ${k.losses} L`)}
      ${stat("Profit factor", k.profitFactor == null ? "—" : isFinite(k.profitFactor) ? k.profitFactor.toFixed(2) : "∞", `Expectancy ${usd(k.expectancy)}`)}
      ${stat("Green days", pct(k.days ? (k.greenDays / k.days) * 100 : null), `${k.greenDays} of ${k.days}`)}
      ${stat("Avg win / loss", `<span class="pos">${usd0(k.avgWin)}</span> / <span class="neg">${usd0(Math.abs(k.avgLoss))}</span>`, k.payoff ? `Payoff ${k.payoff.toFixed(2)}` : "")}
      ${stat("Max drawdown", `<span class="neg">${usd0(k.maxDrawdown)}</span>`, "Peak to low, closed trades")}
      ${stat("Best day", `<span class="pos">${isFinite(k.bestDay[1]) ? usd0(k.bestDay[1]) : "—"}</span>`, k.bestDay[0] ? niceDate(k.bestDay[0]) : "")}
      ${stat("Worst day", `<span class="neg">${isFinite(k.worstDay[1]) ? usd0(k.worstDay[1]) : "—"}</span>`, k.worstDay[0] ? niceDate(k.worstDay[0]) : "")}
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row between" style="margin-bottom:10px"><span class="small muted">${view === "curve" ? "Cumulative P&L" : "Daily P&L"}</span>
        <div class="seg inline" style="width:auto" data-view><button data-v="curve" aria-pressed="${view === "curve"}">Curve</button><button data-v="daily" aria-pressed="${view === "daily"}">Daily</button></div></div>
      <div class="chart-box"><canvas data-chart></canvas></div>
    </div>
    ${g.length ? `<h2 class="section">Gambles</h2>
    <div class="grid two">
      <div class="card stat"><div class="label">Planned trades</div><div class="value ${cls(ngs.net)}">${usd(ngs.net, { cents: false })}</div><div class="hint">${ng.length} trades · ${pct(ngs.winRate)} wins · ${usd(ngs.avg)} each</div></div>
      <div class="card stat"><div class="label">Gambles</div><div class="value ${cls(gs.net)}">${usd(gs.net, { cents: false })}</div><div class="hint">${g.length} trades · ${pct(gs.winRate)} wins · ${usd(gs.avg)} each</div></div>
    </div>` : ""}
    <h2 class="section">Break it down</h2>
    <label class="picker" style="margin-bottom:10px"><span class="muted" style="font-weight:500">By</span><select data-dims aria-label="Break down by">${DIMENSIONS.map((d) => `<option value="${d.id}" ${d.id === dim ? "selected" : ""}>${esc(d.label)}</option>`).join("")}</select><span class="faint">▾</span></label>
    <div class="chips" style="margin-bottom:6px">${["hour", "weekday", "session", "location", "confidence", "gamble"].map((id) => `<button class="chip" data-dim="${id}" aria-pressed="${id === dim}">${esc(DIMENSIONS.find((d) => d.id === id).label)}</button>`).join("")}</div>
    ${best && worst && best !== worst ? `<p class="caption" style="margin:2px 4px 10px">Best: <b>${esc(best.key)}</b> at ${usd(best.avg)} a trade. Weakest: <b>${esc(worst.key)}</b> at ${usd(worst.avg)} a trade (groups with 3 or more trades).</p>` : ""}
    <div class="list bk">${rows
      .map(
        (r) => `<div class="bk-row"><span class="k" title="${esc(r.key)}">${esc(r.key)}</span>
        <span class="bk-track"><span class="mid"></span><i class="${r.net >= 0 ? "p" : "n"}" style="width:${((Math.abs(r.net) / max) * 50).toFixed(1)}%"></i></span>
        <span class="v"><span class="${cls(r.net)}">${usd(r.net, { cents: false })}</span><small>${r.n} · ${pct(r.winRate)} W</small></span></div>`,
      )
      .join("")}</div>
    ${mc.slipped.n ? `<h2 class="section">What mistakes cost</h2>
    <div class="grid two">
      <div class="card stat"><div class="label">Trades with a mistake</div><div class="value ${cls(mc.slipped.pnl)}">${usd(mc.slipped.pnl, { cents: false })}</div><div class="hint">${mc.slipped.n} trades</div></div>
      <div class="card stat"><div class="label">Clean trades</div><div class="value ${cls(mc.clean.pnl)}">${usd(mc.clean.pnl, { cents: false })}</div><div class="hint">${mc.clean.n} trades</div></div>
    </div>` : ""}
    ` : `<div class="empty"><h3>No trades match</h3><p>Change the filter to see your numbers.</p></div>`}
  `;
  const canvas = root.querySelector("[data-chart]");
  if (canvas) {
    const days = dailySeries(list);
    if (view === "curve") {
      let eq = 0;
      lineChart(canvas, days.map(([d]) => d), days.map(([, p]) => +(eq += p).toFixed(2)));
    } else barChart(canvas, days.map(([d]) => d), days.map(([, p]) => +p.toFixed(2)));
  }
  root.onchange = (e) => {
    if (e.target.matches("[data-dims]")) {
      dim = e.target.value;
      const y = scrollY;
      renderInsights(root);
      scrollTo(0, y);
    }
  };
  root.onclick = (e) => {
    const d = e.target.closest("[data-dim]")?.dataset.dim;
    const v = e.target.closest("[data-view] button")?.dataset.v;
    if (d) {
      dim = d;
      const y = scrollY;
      renderInsights(root);
      scrollTo(0, y);
    }
    if (v) {
      view = v;
      renderInsights(root);
    }
  };
}

const stat = (label, value, hint = "") =>
  `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}</div>`;
