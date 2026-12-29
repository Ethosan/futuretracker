import { countsAsTrade } from "../../trade.js";
// Insights in tabs: overview, time, setups, behavior, weekly reviews, account comparison and money.
// Everything follows the global filter bar except Money, which is about cash, not trades.
import { app, saveRecords } from "../store.js";
import { tradingToday } from "../market.js";
import {
  applyFilters, breakdown, DIMENSIONS, kpis, dailySeries, isGamble, heatmap, rSeries, beyond,
  weeks, weekOf, adherenceOf, cashByMonth,
} from "../analytics.js";
import { summarize, mistakeCost } from "../../stats.js";
import { isoDate } from "../../format.js";
import { accountMetrics, accountName, nameParts, ACTIVE, INCOME, moneyByFirm } from "../model.js";
import { esc, usd, usd0, cls, pct, niceDate, openSheet, toast, chips, bindChips, chipValues, money, info, icon } from "../ui.js";
import { filterBar, tradeRow } from "./journal.js";
import { lineChart, barChart, multiLine, inOutChart, rLine } from "./charts.js";
import { openQuickTag, openSignalTag } from "../sheets/quicktag.js";
import { signalStats, signalMin, SIGNAL_MINS } from "../signals.js";
import { openTxnSheet } from "../sheets/account.js";
import { mentorChat } from "./mentor.js";

export const TABS = [
  ["overview", "Overview"],
  ["mentor", "Mentor"],
  ["time", "Time"],
  ["setups", "Setups"],
  ["signals", "Signals"],
  ["behavior", "Behaviour"],
  ["money", "Money"],
];
// Opened from elsewhere: Weekly from Home, Compare from Accounts.
const HIDDEN = { weekly: "Weekly review", compare: "Compare" };

const ui = { sigSource: "live", tab: "overview", dim: "hour", view: "curve", unit: "usd", tz: "local", timeDim: "weekday", compare: null };

export function renderInsights(root, tab) {
  if (tab && (TABS.some(([id]) => id === tab) || HIDDEN[tab])) ui.tab = tab;
  const ledger = applyFilters(app.enriched, app.filters);
  const list = ["overview", "weekly"].includes(ui.tab) ? ledger : ledger.filter(countsAsTrade);
  const k = kpis(list);
  const body = { overview, mentor: mentorChat, time, setups, signals: signalsTab, behavior, weekly, compare, money: moneyTab }[ui.tab](list, k);

  root.innerHTML = `
    ${HIDDEN[ui.tab] ? `<a class="back" href="${ui.tab === "compare" ? "#accounts" : "#today"}">${icon("back", 'style="width:18px;height:18px"')} ${ui.tab === "compare" ? "Accounts" : "Home"}</a><div class="topbar"><div><h1>${HIDDEN[ui.tab]}</h1></div></div>` : `<div class="topbar"><div><h1>Insights</h1></div></div>
    <nav class="tabs" aria-label="Insights">${TABS.map(([id, l]) => `<button data-tab="${id}" aria-pressed="${ui.tab === id}">${l}</button>`).join("")}</nav>`}
    ${["money","compare","mentor"].includes(ui.tab) ? "" : filterBar()}
    ${ledger.some(t => !countsAsTrade(t)) && ui.tab === "overview" ? '<p class="muted small">Net and drawdown include P&amp;L-only entries. Trade stats exclude them.</p>' : ""}
    ${body.html}`;
  body.after?.(root, list);

  const redraw = () => {
    const y = scrollY;
    renderInsights(root);
    scrollTo(0, y);
  };
  root.onchange = (e) => {
    if (e.target.matches("[data-dims]")) {
      ui.dim = e.target.value;
      redraw();
    }
  };
  root.onclick = (e) => {
    const b = (sel) => e.target.closest(sel);
    if (b("[data-tab]")) {
      ui.tab = b("[data-tab]").dataset.tab;
      history.replaceState(null, "", "#insights/" + ui.tab);
      renderInsights(root);
      root.querySelector(".tabs [aria-pressed=true]")?.scrollIntoView?.({ inline: "center", block: "nearest" });
      return;
    }
    if (b("[data-dim]")) (ui.dim = b("[data-dim]").dataset.dim), redraw();
    if (b("[data-view] button")) (ui.view = b("[data-view] button").dataset.v), redraw();
    if (b("[data-unit] button")) (ui.unit = b("[data-unit] button").dataset.v), redraw();
    if (b("[data-tz] button")) (ui.tz = b("[data-tz] button").dataset.v), redraw();
    if (b("[data-timedim] button")) (ui.timeDim = b("[data-timedim] button").dataset.v), redraw();
    if (b("[data-quicktag]")) openQuickTag(list);
    if (b("[data-sigtag]")) openSignalTag(signalTrades());
    if (b("[data-sigsource] button")) (ui.sigSource = b("[data-sigsource] button").dataset.v), redraw();
    if (b("[data-sigmin] button")) saveRecords({ ...app.settings, signalMin: Number(b("[data-sigmin] button").dataset.v) }).then(redraw).catch(() => {});
    if (b("[data-week]")) openWeek(b("[data-week]").dataset.week, list);
    if (b("[data-pick-compare]")) pickCompare(redraw);
    if (b("[data-add-txn]")) openTxnSheet(null);
  };
}

const stat = (label, value) => `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div></div>`;
const emptyState = () => ({ html: app.enriched.length ? `<div class="f-empty">No trades match these filters</div>` : `<div class="panel empty"><h3>No trades yet</h3><p class="muted">Insights fill in as you log trades.</p></div>` });
const ratio = (x, d = 2) => (x == null ? "—" : isFinite(x) ? x.toFixed(d) : "No losses");
const rText = (r) => (r == null ? "—" : (r >= 0 ? "+" : "") + r.toFixed(2) + "R");

// Bar and dollars only; a tap shows trades, win rate and anything extra.
function bars(rows, { extra = () => "" } = {}) {
  if (!rows.length) return "";
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  return `<div class="list bk">${rows
    .map(
      (r) => `<button class="bk-row" data-info="${esc(`${r.key}: ${r.n} trades, ${pct(r.winRate)} wins, ${usd(r.avg, { cents: false })} each${extra(r)}`)}"><span class="k">${esc(r.key)}</span>
      <span class="bk-track"><span class="mid"></span><i class="${r.net >= 0 ? "p" : "n"}" style="width:${((Math.abs(r.net) / max) * 50).toFixed(1)}%"></i></span>
      <span class="v num ${cls(r.net)}">${money(r.net, { sign: true })}</span></button>`,
    )
    .join("")}</div>`;
}

// Overview: three numbers, the curve, the best and worst group. The rest under More stats.
function overview(list, k) {
  if (!list.length) return emptyState();
  const b = beyond(list);
  const rows = breakdown(list, ui.dim);
  const ranked = rows.filter((r) => r.n >= 3 && r.key !== "Not set");
  const best = [...ranked].sort((a, c) => c.avg - a.avg)[0];
  const worst = [...ranked].sort((a, c) => a.avg - c.avg)[0];
  const sess = breakdown(list, "session").filter((r) => r.n >= 3 && r.key !== "Not set");
  const sBest = [...sess].sort((a, c) => c.avg - a.avg)[0];
  const day = breakdown(list, "weekday").filter((r) => r.n >= 3);
  const dWorst = [...day].sort((a, c) => a.avg - c.avg)[0];
  return {
    html: `
    <div class="grid three" style="margin-top:6px">
      ${stat("Net", `<span class="${cls(k.net)}">${money(k.net, { sign: true })}</span>`)}
      ${stat("Win rate", k.total ? pct(k.winRate) : "N/A")}
      ${stat("Profit factor", ratio(k.profitFactor))}
    </div>
    <div class="card chart-card" style="margin-top:12px">
      <div class="row between" style="margin-bottom:10px;gap:8px">
        <div class="seg inline" data-view><button data-v="curve" aria-pressed="${ui.view === "curve"}">Curve</button><button data-v="daily" aria-pressed="${ui.view === "daily"}">Daily</button></div>
        ${ui.view === "curve" ? `<div class="seg inline" data-unit><button data-v="usd" aria-pressed="${ui.unit === "usd"}">$</button><button data-v="r" aria-pressed="${ui.unit === "r"}">R</button></div>` : ""}
      </div>
      <div class="chart-box"><canvas data-chart></canvas></div>
    </div>
    ${sBest || dWorst ? `<div class="chips wrap" style="margin-top:12px">${sBest ? `<span class="chip static pos">Best: ${esc(sBest.key)} ${money(sBest.avg, { sign: true })}/trade</span>` : ""}${dWorst && dWorst.avg < 0 ? `<span class="chip static neg">Worst: ${esc(dWorst.key)} ${money(dWorst.avg, { sign: true })}/trade</span>` : ""}</div>` : ""}
    <details class="fold"><summary><span>More stats</span></summary>
      <div class="grid two">
        ${stat("Avg R", rText(k.avgR))}
        ${stat("Plan followed", b.adherence == null ? "—" : pct(b.adherence * 100))}
        ${stat("Reviewed", b.reviewed == null ? "—" : pct(b.reviewed * 100))}
        ${stat("Expectancy", money(k.expectancy, { sign: true }))}
        ${stat("Avg win / loss", `<span class="pos">${money(k.avgWin)}</span> / <span class="neg">${money(Math.abs(k.avgLoss))}</span>`)}
        ${stat("Payoff", ratio(b.payoff))}
        ${stat("Max drawdown", `<span class="neg">${money(k.maxDrawdown)}</span>`)}
        ${stat("Best day's share", b.bestDayShare == null ? "—" : pct(b.bestDayShare * 100))}
        ${stat("Without best trade", `<span class="${cls(b.withoutBest)}">${money(b.withoutBest, { sign: true })}</span>`)}
        ${stat("Drawdown now", b.inDrawdown ? `<span class="neg">${money(b.drawdownNow)}</span>` : `<span class="pos">At the high</span>`)}
      </div>
    </details>
    <div class="h-head"><h2>Break it down</h2></div>
    <div class="chips scroll-x" style="margin-bottom:8px">${DIMENSIONS.filter((d) => !["copy", "status"].includes(d.id)).map((d) => `<button class="chip" data-dim="${d.id}" aria-pressed="${d.id === ui.dim}">${esc(d.label)}</button>`).join("")}</div>
    ${best && worst && best !== worst ? `<div class="chips wrap" style="margin-bottom:8px"><span class="chip static pos">${esc(best.key)} ${money(best.avg, { sign: true })}</span><span class="chip static neg">${esc(worst.key)} ${money(worst.avg, { sign: true })}</span></div>` : ""}
    ${bars(rows)}`,
    after(root) {
      const canvas = root.querySelector("[data-chart]");
      if (!canvas) return;
      const days = dailySeries(list);
      if (ui.view === "daily") return barChart(canvas, days.map(([d]) => d), days.map(([, p]) => +p.toFixed(2)));
      if (ui.unit === "r") {
        const rs = rSeries(list);
        return rLine(canvas, rs.map(([d]) => d), rs.map(([, r]) => +r.toFixed(2)));
      }
      let eq = 0;
      lineChart(canvas, days.map(([d]) => d), days.map(([, p]) => +(eq += p).toFixed(2)));
    },
  };
}

const two = (x) => String(x).padStart(2, "0");

// Time: a weekday by hour map, the best and worst windows, and a table.
function time(list) {
  if (!list.length) return emptyState();
  const h = heatmap(list, ui.tz);
  const rows = breakdown(list, ui.timeDim);
  const win = (c, tone) => `<span class="chip static ${tone}">${c.day} ${two(c.hour)}:00 ${money(c.net, { sign: true })}</span>`;
  return {
    html: `
    <div class="card" style="margin-top:6px">
      <div class="row between" style="gap:8px;margin-bottom:10px">
        <span class="label">Weekday × hour</span>
        <div class="seg inline" data-tz><button data-v="local" aria-pressed="${ui.tz === "local"}">My time</button><button data-v="et" aria-pressed="${ui.tz === "et"}">New York</button></div>
      </div>
      ${h.days.length ? `<div class="heat" style="--cols:${h.hours.length}">
        <span></span>${h.hours.map((x, i) => `<span class="hh">${h.hours.length <= 12 || i % 3 === 0 ? two(x) : ""}</span>`).join("")}
        ${h.days
          .map(
            (d) => `<span class="hd">${d}</span>${h.hours
              .map((x) => {
                const c = h.cells.get(d + "|" + x);
                if (!c) return `<span class="hc"></span>`;
                const a = Math.min(1, 0.2 + (Math.abs(c.net) / h.max) * 0.8).toFixed(2);
                return `<span class="hc ${c.net >= 0 ? "p" : "n"}" style="--a:${a}" title="${d} ${two(x)}:00 · ${usd(c.net, { cents: false })} · ${c.n} trades"></span>`;
              })
              .join("")}`,
          )
          .join("")}
      </div>
` : `<div class="empty"><p>No times yet</p></div>`}
    </div>
    ${h.best.length || h.worst.length ? `<div class="chips wrap" style="margin-top:12px">${h.best.map((c) => win(c, "pos")).join("")}${h.worst.map((c) => win(c, "neg")).join("")}</div>` : ""}
    <div class="h-head"><h2>By</h2></div>
    <div class="seg" data-timedim style="margin-bottom:10px">${[["weekday", "Day"], ["hour", "Hour"], ["session", "Session"], ["hold", "Hold"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${ui.timeDim === v}">${l}</button>`).join("")}</div>
    ${bars(rows, { extra: (r) => adherenceText(list, ui.timeDim, r.key) })}`,
  };
}

function adherenceText(list, dimId, key) {
  const dim = DIMENSIONS.find((d) => d.id === dimId);
  const mine = list.filter((t) => dim.keys(t).includes(key) && adherenceOf(t));
  if (!mine.length) return "";
  return ` · ${pct((mine.filter((t) => adherenceOf(t) === "followed").length / mine.length) * 100)} on plan`;
}

// Setups: which setups pay, how often the plan is followed on each, and what is untagged.
function setups(list) {
  if (!list.length) return emptyState();
  const rows = breakdown(list, "strategy");
  const b = beyond(list);
  const withR = (key) => {
    const mine = list.filter((t) => (key === "Not set" ? !t.strat : (t.strat || "").split(" | ").includes(key)));
    const s = summarize(mine);
    return s.avgR == null ? "" : " · " + rText(s.avgR);
  };
  return {
    html: `
    ${b.untagged ? `<button class="chip tag-chip" style="margin-top:6px" data-quicktag>${b.untagged} to tag</button>` : ""}
    <div class="h-head"><h2>Setups</h2></div>
    ${bars(rows, { extra: (r) => withR(r.key) + adherenceText(list, "strategy", r.key) })}
    <div class="h-head"><h2>Grade</h2></div>
    ${bars(breakdown(list, "grade"))}`,
  };
}

// Live, backtest or both, under the same filters as the rest of Insights.
function signalTrades() {
  const src = (ui.sigSource === "bt" ? app.backtests : ui.sigSource === "all" ? app.allTrades : app.enriched).filter(countsAsTrade);
  return applyFilters(src || [], app.filters);
}

// Signals: what triggered each trade, and which ones pay. A signal is only judged once it has enough trades.
function signalsTab() {
  const list = signalTrades();
  const min = signalMin(app.settings);
  const st = signalStats(list, min);
  const source = app.backtests?.length
    ? `<div class="seg inline sig-source" data-sigsource>${[["live", "Live"], ["bt", "Backtest"], ["all", "Both"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${ui.sigSource === v}">${l}</button>`).join("")}</div>`
    : "";
  const tagBtn = st.untagged ? `<button class="chip tag-chip" data-sigtag>${st.untagged === 1 ? "1 trade" : st.untagged + " trades"} with no signal</button>` : "";
  if (!st.rows.length)
    return {
      html: `${source}<div class="panel empty sig-empty"><h3>No signals yet</h3>
      <p class="muted">When you log a trade, pick what triggered it under the size and setup. Win rate, average R and P&amp;L for each signal show here.</p>
      ${st.untagged ? `<button class="btn primary" data-sigtag>Tag past trades</button>` : ""}</div>`,
    };
  const card = (r) => `<div class="card sig-card${r.enough ? "" : " thin"}">
      <div class="row between sig-top"><div class="title">${esc(r.key)}</div><div class="meta num">${r.n} ${r.n === 1 ? "trade" : "trades"}${r.rCount && r.rCount < r.n ? ` · R on ${r.rCount}` : ""}</div></div>
      <div class="sig-figs">
        <div><span class="label">Win rate</span><span class="v num">${pct(r.winRate)}</span></div>
        <div><span class="label">Avg R</span><span class="v num ${r.avgR == null ? "" : cls(r.avgR)}">${rText(r.avgR)}</span></div>
        <div><span class="label">P&amp;L</span><span class="v num ${cls(r.net)}">${money(r.net, { sign: true })}</span></div>
      </div>
      ${r.enough ? "" : `<div class="sig-thin"><div class="progress"><i style="width:${((r.n / min) * 100).toFixed(1)}%"></i></div><span>Too few to judge yet. ${r.left} more ${r.left === 1 ? "trade" : "trades"} to reach ${min}.</span></div>`}
    </div>`;
  const judged = st.rows.filter((r) => r.enough);
  const early = st.rows.filter((r) => !r.enough);
  return {
    html: `${source}
    <div class="sig-bar">${tagBtn}</div>
    ${judged.length ? `<div class="h-head"><h2>Enough trades to judge</h2></div><div class="sig-list">${judged.map(card).join("")}</div>` : ""}
    ${early.length ? `<div class="h-head"><h2>${judged.length ? "Still building up" : "Building up"}${info(`A signal's numbers can swing a lot over a handful of trades. They count here once a signal has ${min} trades.`)}</h2></div><div class="sig-list">${early.map(card).join("")}</div>` : ""}
    <div class="sig-foot">
      <span class="muted small">Judge a signal after</span>
      <div class="seg inline" data-sigmin>${SIGNAL_MINS.map((n) => `<button data-v="${n}" aria-pressed="${n === min}">${n}</button>`).join("")}</div>
    </div>
    <p class="sig-edit"><a class="link small" href="#settings/signals">Add, remove or rename signals</a></p>`,
  };
}

const pair2 = (mc) => `<div class="grid two" style="margin-bottom:10px">
  <div class="card stat"><div class="label">With a mistake</div><div class="value ${cls(mc.slipped.pnl)}">${money(mc.slipped.pnl, { sign: true })}</div></div>
  <div class="card stat"><div class="label">Clean</div><div class="value ${cls(mc.clean.pnl)}">${money(mc.clean.pnl, { sign: true })}</div></div></div>`;

// Behaviour: plan adherence, gambles, mistakes and feelings.
function behavior(list) {
  if (!list.length) return emptyState();
  const mc = mistakeCost(list.map((t) => ({ ...t, mistake: (t.mistake || "").split(" | ")[0] })));
  const g = list.filter(isGamble);
  const ng = list.filter((t) => !isGamble(t));
  const fol = list.filter((t) => adherenceOf(t) === "followed");
  const brk = list.filter((t) => adherenceOf(t) === "broke");
  const pair = (a, b, la, lb) => {
    const sa = summarize(a);
    const sb = summarize(b);
    return `<div class="grid two">
      <div class="card stat"><div class="label">${la} ${info(`${a.length} trades, ${pct(sa.winRate)} wins, ${usd(sa.avg, { cents: false })} each`)}</div><div class="value ${cls(sa.net)}">${money(sa.net, { sign: true })}</div></div>
      <div class="card stat"><div class="label">${lb} ${info(`${b.length} trades, ${pct(sb.winRate)} wins, ${usd(sb.avg, { cents: false })} each`)}</div><div class="value ${cls(sb.net)}">${money(sb.net, { sign: true })}</div></div>
    </div>`;
  };
  return {
    html: `
    <div class="h-head"><h2>Plan</h2></div>
    ${pair(fol, brk, "Followed", "Broke it")}

    ${g.length ? `<div class="h-head"><h2>Gambles</h2></div>${pair(ng, g, "Planned", "Gambles")}` : ""}
    ${list.some((t) => t._habits?.length) ? `<div class="h-head"><h2>Habits the app spotted</h2></div>${pair(list.filter((t) => !t._habits?.length), list.filter((t) => t._habits?.length), "Clean trades", "With a habit")}${bars(breakdown(list, "habit").filter((r) => r.key !== "None spotted"))}` : ""}
    <div class="h-head"><h2>Mistakes</h2></div>
    ${mc.slipped.n ? pair2(mc) : ""}
    ${bars(breakdown(list, "mistake"))}
    <div class="h-head"><h2>Feelings</h2></div>
    ${bars(breakdown(list, "emotion"))}
    <div class="h-head"><h2>Confidence</h2></div>
    ${bars(breakdown(list, "confidence"))}`,
  };
}

// Weekly: each week's numbers made for you, with a short reflection you can save.
function weekly(list) {
  if (!list.length) return emptyState();
  const ws = weeks(list);
  const done = new Map(app.reviews.map((r) => [r.week, r]));
  const thisWeek = weekOf(tradingToday());
  const endOf = (w) => {
    const d = new Date(w + "T12:00");
    d.setDate(d.getDate() + 6);
    return isoDate(d);
  };
  return {
    html: `
    <div class="list">${ws
      .map((w) => {
        const r = done.get(w.week);
        return `<button class="item" data-week="${w.week}">
          <div class="grow row"><span class="title">${niceDate(w.week)} – ${niceDate(endOf(w.week))}</span>${r?.reviewed ? `<i class="sdot s-funded" title="Reviewed"></i>` : w.week === thisWeek ? `<span class="pill">Now</span>` : ""}</div>
          <div class="end num ${cls(w.net)}" style="font-weight:650">${money(w.net, { sign: true })}</div></button>`;
      })
      .join("")}</div>`,
  };
}

function openWeek(week, list) {
  const w = weeks(list).find((x) => x.week === week);
  if (!w) return;
  const r = app.reviews.find((x) => x.week === week) || { id: "review_" + week, kind: "review", week };
  const body = document.createElement("form");
  body.innerHTML = `
    <div class="grid two">
      ${stat("Net", `<span class="${cls(w.net)}">${money(w.net, { sign: true })}</span>`)}
      ${stat("Top mistake", w.topMistake ? esc(w.topMistake.key) : "None")}
    </div>
    <div class="form-group">
      <div class="field stack"><label for="wr-a">What worked</label><textarea id="wr-a" name="worked" rows="2">${esc(r.worked || "")}</textarea></div>
      <div class="field stack"><label for="wr-d">Focus next week</label><textarea id="wr-d" name="focus" rows="2">${esc(r.focus || "")}</textarea></div>
      <div class="field"><label for="wr-e">Week reviewed</label><span class="grow"></span><input id="wr-e" name="reviewed" type="checkbox" class="toggle" ${r.reviewed || !r.updatedAt ? "checked" : ""}></div>
    </div>
    <div class="list" style="margin-top:14px">${w.trades
      .slice()
      .sort((a, b) => (b.date + (b.entryTime || b.exitTime || "")).localeCompare(a.date + (a.entryTime || a.exitTime || "")))
      .map(tradeRow)
      .join("")}</div>`;
  openSheet({
    title: "Week of " + niceDate(week),
    body,
    onDone: async () => {
      const el = body.elements;
      await saveRecords([{ ...r, worked: el.worked.value, focus: el.focus.value, reviewed: el.reviewed.checked }]);
      toast("Week saved");
    },
  });
}

// Compare: two to four accounts side by side, with their curves on one chart.
function compare() {
  if (!app.accounts.length) return { html: `<div class="empty"><h3>No accounts yet</h3><p>Add accounts to compare them.</p></div>` };
  if (!ui.compare) ui.compare = app.accounts.filter((a) => ACTIVE.has(a.status)).slice(0, 3).map((a) => a.id);
  const picked = ui.compare.map((id) => app.accounts.find((a) => a.id === id)).filter(Boolean);
  const m = picked.map((a) => ({ a, m: accountMetrics(a, app.trades, app.txns), s: summarize(app.allTrades.filter((t) => t._acc?.id === a.id)) }));
  const row = (label, fn) => `<tr><th>${label}</th>${m.map((x) => `<td>${fn(x)}</td>`).join("")}</tr>`;
  const stage = { eval: "Evaluation", funded: "Funded", live: "Live" };
  return {
    html: `
    <div class="row between" style="margin:6px 2px 10px"><span class="small muted">${picked.length} of ${app.accounts.length} accounts</span><button class="btn small" data-pick-compare>Choose</button></div>
    ${picked.length ? `<div class="card compare-wrap"><table class="compare">
      <thead><tr><th></th>${m.map((x) => `<th>${nameParts(x.a).firm ? `<span class="acc-firm">${esc(nameParts(x.a).firm)}</span>` : ""}${esc(nameParts(x.a).name)}</th>`).join("")}</tr></thead>
      <tbody>
        ${row("Stage", (x) => stage[x.m.phase] || "—")}
        ${row("Balance", (x) => usd0(x.m.balance))}
        ${row("To target", (x) => (x.m.targetPct != null ? pct(Math.min(1, x.m.targetPct) * 100) : "—"))}
        ${row("Today", (x) => `<span class="${cls(x.m.todayPnl)}">${usd0(x.m.todayPnl)}</span>`)}
        ${row("Daily loss left", (x) => (x.m.dllRoom != null ? usd0(x.m.dllRoom) : "—"))}
        ${row("Drawdown left", (x) => (x.m.room != null ? `<span class="${x.m.roomPct < 0.3 ? "neg" : ""}">${usd0(x.m.room)}</span>` : "—"))}
        ${row("Net P&amp;L", (x) => `<span class="${cls(x.s.net)}">${usd0(x.s.net)}</span>`)}
        ${row("Trades", (x) => x.s.total)}
        ${row("Win rate", (x) => x.s.total ? pct(x.s.winRate) : "N/A")}
      </tbody></table></div>
    <div class="card" style="margin-top:12px"><div class="small muted" style="margin-bottom:10px">Cumulative P&amp;L in this stage</div><div class="chart-box"><canvas data-compare-chart></canvas></div></div>` : `<div class="empty"><p>Choose up to four accounts.</p></div>`}`,
    after(root) {
      const canvas = root.querySelector("[data-compare-chart]");
      if (!canvas) return;
      const dates = [...new Set(m.flatMap((x) => x.m.daily.map(([d]) => d)))].sort();
      multiLine(
        canvas,
        dates,
        m.map((x) => {
          const by = new Map(x.m.daily);
          let eq = 0;
          return { label: accountName(x.a), values: dates.map((d) => +(eq += by.get(d) || 0).toFixed(2)) };
        }),
      );
    },
  };
}

function pickCompare(done) {
  const all = app.accounts.filter((a) => a.status !== "closed");
  const body = document.createElement("div");
  body.innerHTML = `${chips(
    "cmp",
    all.map((a) => ({ v: a.id, l: accountName(a) })),
    ui.compare || [],
    { multi: true },
  )}<p class="form-error" data-error hidden></p>`;
  bindChips(body);
  openSheet({
    title: "Compare accounts",
    body,
    onDone: () => {
      const v = chipValues(body, "cmp");
      if (v.length > 4) {
        const e = body.querySelector("[data-error]");
        e.textContent = "Four at most.";
        e.hidden = false;
        return false;
      }
      ui.compare = v;
      done();
    },
  });
}

// Money: money in against money out, overall and by firm, by month, and the history.
let allTxns = false;
function moneyTab() {
  const { rows, total } = moneyByFirm(app.accounts, app.txns);
  const months = cashByMonth(app.txns, INCOME);
  const sorted = app.txns.slice().sort((a, b) => b.date.localeCompare(a.date));
  const recent = allTxns ? sorted : sorted.slice(0, 10);
  const name = (id) => {
    const a = app.accounts.find((x) => x.id === id);
    return a ? accountName(a) : "General";
  };
  const bar = (f) => `<div class="io-bar slim"><i class="in" style="flex:${Math.max(f.in, 0.001)}"></i><i class="out" style="flex:${Math.max(f.out, 0.001)}"></i></div>`;
  return {
    html: `
    <div class="card net-line" style="margin-top:6px"><div class="row between" style="align-items:baseline"><span class="label">Net</span>${total.pending ? `<span class="small muted">${fmt(total.pending)} pending</span>` : ""}</div>
      <div class="nl-v num ${cls(total.net)}">${fmt(total.net, true)}</div>${bar(total)}
      <div class="row between small"><span class="pos">In ${fmt(total.in)}</span><span class="neg">Out ${fmt(total.out)}</span></div></div>
    <div class="card chart-card" style="margin-top:12px"><div class="chart-box"><canvas data-money-chart></canvas></div></div>
    ${rows.length ? `<div class="h-head"><h2>By firm</h2></div><div class="list">${rows
      .map((f) => `<div class="item firm-io"><div class="grow"><div class="title">${esc(f.firm)}</div>${bar(f)}</div><div class="end num ${cls(f.net)}" style="font-weight:650">${fmt(f.net, true)}</div></div>`)
      .join("")}</div>` : ""}
    <div class="h-head"><h2>History</h2><button class="link" data-add-txn>Add</button></div>
    ${recent.length ? `<div class="list">${recent
      .map(
        (t) => `<div class="item"><div class="grow"><div class="title">${esc(t.type)}${t.pending ? ` <span class="pill">Pending</span>` : ""}</div><div class="meta wraps">${niceDate(t.date)} · ${esc(name(t.accountId))}</div></div>
        <div class="end num ${INCOME.has(t.type) ? "pos" : "neg"}" style="font-weight:600">${INCOME.has(t.type) ? "+" : "−"}${fmt(t.amount)}</div></div>`,
      )
      .join("")}</div>${!allTxns && sorted.length > 10 ? `<button class="btn block" style="margin-top:10px" data-all-txns>All ${sorted.length}</button>` : ""}` : `<div class="empty"><p>No fees or payouts yet</p></div>`}`,
    after(root) {
      const canvas = root.querySelector("[data-money-chart]");
      if (canvas) inOutChart(canvas, months.map((r) => r.month.slice(2).replace("-", "/")), months.map((r) => +r.income.toFixed(2)), months.map((r) => +r.spend.toFixed(2)));
      root.querySelector("[data-all-txns]")?.addEventListener("click", () => {
        allTxns = true;
        renderInsights(root);
      });
    },
  };
}
const fmt = (v, sign = false) => money(v, { sign });
