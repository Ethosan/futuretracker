// Insights in tabs: overview, time, setups, behavior, weekly reviews, account comparison and money.
// Everything follows the global filter bar except Money, which is about cash, not trades.
import { app, saveRecords } from "../store.js";
import {
  applyFilters, breakdown, DIMENSIONS, kpis, dailySeries, isGamble, heatmap, rSeries, beyond,
  weeks, weekOf, adherenceOf, cashByMonth,
} from "../analytics.js";
import { summarize, mistakeCost } from "../../stats.js";
import { isoDate } from "../../format.js";
import { accountMetrics, accountName, ACTIVE, INCOME, cashSummary } from "../model.js";
import { esc, usd, usd0, cls, pct, niceDate, openSheet, toast, chips, bindChips, chipValues } from "../ui.js";
import { filterBar } from "./journal.js";
import { lineChart, barChart, multiLine, inOutChart, rLine } from "./charts.js";
import { openQuickTag } from "../sheets/quicktag.js";
import { openTxnSheet } from "../sheets/account.js";

export const TABS = [
  ["overview", "Overview"],
  ["time", "Time"],
  ["setups", "Setups"],
  ["behavior", "Behavior"],
  ["weekly", "Weekly"],
  ["compare", "Compare"],
  ["money", "Money"],
];

const ui = { tab: "overview", dim: "hour", view: "curve", unit: "usd", tz: "local", timeDim: "weekday", compare: null };

export function renderInsights(root, tab) {
  if (tab && TABS.some(([id]) => id === tab)) ui.tab = tab;
  const list = applyFilters(app.enriched, app.filters);
  const k = kpis(list);
  const body = { overview, time, setups, behavior, weekly, compare, money }[ui.tab](list, k);

  root.innerHTML = `
    <div class="topbar"><div><h1>Insights</h1><div class="sub">${ui.tab === "money" ? `${app.txns.length} fees and payouts` : `${list.length} trades over ${k.days} days`}</div></div></div>
    <nav class="tabs" aria-label="Insights">${TABS.map(([id, l]) => `<button data-tab="${id}" aria-pressed="${ui.tab === id}">${l}</button>`).join("")}</nav>
    ${ui.tab === "money" || ui.tab === "compare" ? "" : filterBar()}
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
    if (b("[data-week]")) openWeek(b("[data-week]").dataset.week, list);
    if (b("[data-pick-compare]")) pickCompare(redraw);
    if (b("[data-add-txn]")) openTxnSheet(null);
  };
}

const stat = (label, value, hint = "") =>
  `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}</div>`;
const empty = { html: `<div class="empty"><h3>No trades match</h3><p>Change the filter to see your numbers.</p></div>` };
const ratio = (x, d = 2) => (x == null ? "—" : isFinite(x) ? x.toFixed(d) : "∞");
const rText = (r) => (r == null ? "—" : (r >= 0 ? "+" : "") + r.toFixed(2) + "R");

function bars(rows, { extra = () => "" } = {}) {
  if (!rows.length) return `<p class="caption" style="margin:0 4px">Nothing to show yet.</p>`;
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  return `<div class="list bk">${rows
    .map(
      (r) => `<div class="bk-row"><span class="k" title="${esc(r.key)}">${esc(r.key)}</span>
      <span class="bk-track"><span class="mid"></span><i class="${r.net >= 0 ? "p" : "n"}" style="width:${((Math.abs(r.net) / max) * 50).toFixed(1)}%"></i></span>
      <span class="v"><span class="${cls(r.net)}">${usd(r.net, { cents: false })}</span><small>${r.n} · ${pct(r.winRate)} W${extra(r)}</small></span></div>`,
    )
    .join("")}</div>`;
}

// Overview: the headline, the curve and what sits behind the result.
function overview(list, k) {
  if (!list.length) return empty;
  const b = beyond(list);
  const rows = breakdown(list, ui.dim);
  const best = rows.filter((r) => r.n >= 3).sort((a, c) => c.avg - a.avg)[0];
  const worst = rows.filter((r) => r.n >= 3).sort((a, c) => a.avg - c.avg)[0];
  return {
    html: `
    <div class="grid four" style="margin-top:6px">
      ${stat("Net P&L", `<span class="${cls(k.net)}">${usd(k.net, { cents: false })}</span>`, `${usd(k.avg)} per trade`)}
      ${stat("Win rate", pct(k.winRate), `${k.wins} W · ${k.losses} L`)}
      ${stat("Profit factor", ratio(k.profitFactor), `Expectancy ${usd(k.expectancy)}`)}
      ${stat("Avg R", rText(k.avgR), k.rCount ? `${k.rCount} trades with a stop` : "Add a stop to see R")}
      ${stat("Plan followed", b.adherence == null ? "—" : pct(b.adherence * 100), b.adherenceKnown ? `${b.adherenceKnown} trades marked` : "Mark trades to see this")}
      ${stat("Reviewed", b.reviewed == null ? "—" : pct(b.reviewed * 100), "Trades with tags or notes")}
      ${stat("Avg win / loss", `<span class="pos">${usd0(k.avgWin)}</span> / <span class="neg">${usd0(Math.abs(k.avgLoss))}</span>`, `Green days ${k.greenDays} of ${k.days}`)}
      ${stat("Max drawdown", `<span class="neg">${usd0(k.maxDrawdown)}</span>`, "Peak to low, closed trades")}
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row between" style="margin-bottom:10px;gap:8px">
        <div class="seg inline" data-view><button data-v="curve" aria-pressed="${ui.view === "curve"}">Curve</button><button data-v="daily" aria-pressed="${ui.view === "daily"}">Daily</button></div>
        ${ui.view === "curve" ? `<div class="seg inline" data-unit><button data-v="usd" aria-pressed="${ui.unit === "usd"}">$</button><button data-v="r" aria-pressed="${ui.unit === "r"}">R</button></div>` : ""}
      </div>
      <div class="chart-box"><canvas data-chart></canvas></div>
      ${ui.unit === "r" && ui.view === "curve" && !k.rCount ? `<p class="caption">R needs a stop on the trade. None of these trades have one.</p>` : ""}
    </div>
    <h2 class="section">Behind the result</h2>
    <div class="grid two">
      ${stat("Payoff", ratio(b.payoff), "Average win against average loss")}
      ${stat("Best day's share", b.bestDayShare == null ? "—" : pct(b.bestDayShare * 100), b.bestDay[0] ? `${usd0(b.bestDay[1])} on ${niceDate(b.bestDay[0])}` : "")}
      ${stat("Without the best trade", `<span class="${cls(b.withoutBest)}">${usd(b.withoutBest, { cents: false })}</span>`, b.bestTrade ? `Best trade ${usd0(b.bestTrade.netPnl)}` : "")}
      ${stat("Drawdown", b.inDrawdown ? `<span class="neg">${usd0(b.drawdownNow)} down</span>` : `<span class="pos">At the high</span>`, b.maxDd ? `Worst ${usd0(b.maxDd)}${b.longestDdDays ? ` · ${b.longestDdDays} days to recover` : ""}` : "No drawdown yet")}
    </div>
    <h2 class="section">Break it down</h2>
    <label class="picker" style="margin-bottom:10px"><span class="muted" style="font-weight:500">By</span><select data-dims aria-label="Break down by">${DIMENSIONS.map((d) => `<option value="${d.id}" ${d.id === ui.dim ? "selected" : ""}>${esc(d.label)}</option>`).join("")}</select><span class="faint">▾</span></label>
    <div class="chips" style="margin-bottom:6px">${["hour", "weekday", "session", "location", "confidence", "gamble"].map((id) => `<button class="chip" data-dim="${id}" aria-pressed="${id === ui.dim}">${esc(DIMENSIONS.find((d) => d.id === id).label)}</button>`).join("")}</div>
    ${best && worst && best !== worst ? `<p class="caption" style="margin:2px 4px 10px">Best: <b>${esc(best.key)}</b> at ${usd(best.avg)} a trade. Weakest: <b>${esc(worst.key)}</b> at ${usd(worst.avg)} a trade (groups with 3 or more trades).</p>` : ""}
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
  if (!list.length) return empty;
  const h = heatmap(list, ui.tz);
  const rows = breakdown(list, ui.timeDim);
  const win = (c) => `<li><b>${c.day} ${two(c.hour)}:00</b><span class="num ${cls(c.net)}">${usd(c.net, { cents: false })}</span><small>${c.n} trades · ${pct((c.wins / c.n) * 100)} W</small></li>`;
  return {
    html: `
    <div class="card" style="margin-top:6px">
      <div class="row between" style="gap:8px;margin-bottom:10px">
        <span class="small muted">By weekday and hour</span>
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
      <p class="caption">Green made money, red lost it. Darker is bigger. ${ui.tz === "et" ? "New York's clock." : "This device's clock."}</p>` : `<p class="caption">Add entry or exit times to see this.</p>`}
    </div>
    ${h.best.length || h.worst.length ? `<div class="grid two" style="margin-top:12px">
      <div class="card"><div class="small muted">Best windows</div><ul class="windows">${h.best.map(win).join("") || "<li>Not enough trades yet</li>"}</ul></div>
      <div class="card"><div class="small muted">Worst windows</div><ul class="windows">${h.worst.map(win).join("") || "<li>No losing hour with 2 or more trades</li>"}</ul></div>
    </div>` : ""}
    <h2 class="section">By</h2>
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
  if (!list.length) return empty;
  const rows = breakdown(list, "strategy");
  const b = beyond(list);
  const withR = (key) => {
    const mine = list.filter((t) => (key === "Not set" ? !t.strat : (t.strat || "").split(" | ").includes(key)));
    const s = summarize(mine);
    return s.avgR == null ? "" : " · " + rText(s.avgR);
  };
  return {
    html: `
    ${b.untagged ? `<div class="card nudge" style="margin-top:6px"><div class="grow"><b>${b.untagged === 1 ? "1 trade has" : b.untagged + " trades have"} no setup</b><div class="small muted">Tag them one after another, a tap each.</div></div><button class="btn small primary" data-quicktag>Tag them</button></div>` : ""}
    <h2 class="section">Setups</h2>
    ${bars(rows, { extra: (r) => withR(r.key) + adherenceText(list, "strategy", r.key) })}
    <h2 class="section">Grade</h2>
    ${bars(breakdown(list, "grade"))}`,
  };
}

// Behavior: plan adherence, gambles, mistakes and feelings.
function behavior(list) {
  if (!list.length) return empty;
  const mc = mistakeCost(list.map((t) => ({ ...t, mistake: (t.mistake || "").split(" | ")[0] })));
  const g = list.filter(isGamble);
  const ng = list.filter((t) => !isGamble(t));
  const fol = list.filter((t) => adherenceOf(t) === "followed");
  const brk = list.filter((t) => adherenceOf(t) === "broke");
  const pair = (a, b, la, lb) => {
    const sa = summarize(a);
    const sb = summarize(b);
    return `<div class="grid two">
      <div class="card stat"><div class="label">${la}</div><div class="value ${cls(sa.net)}">${usd(sa.net, { cents: false })}</div><div class="hint">${a.length} trades · ${pct(sa.winRate)} wins · ${usd(sa.avg)} each</div></div>
      <div class="card stat"><div class="label">${lb}</div><div class="value ${cls(sb.net)}">${usd(sb.net, { cents: false })}</div><div class="hint">${b.length} trades · ${pct(sb.winRate)} wins · ${usd(sb.avg)} each</div></div>
    </div>`;
  };
  return {
    html: `
    <h2 class="section" style="margin-top:6px">Following the plan</h2>
    ${pair(fol, brk, "Followed", "Broke it")}
    ${!fol.length && !brk.length ? `<p class="caption">Mark a trade as followed or broken when you log it. Gambles count as broken.</p>` : ""}
    ${g.length ? `<h2 class="section">Gambles</h2>${pair(ng, g, "Planned trades", "Gambles")}` : ""}
    <h2 class="section">Mistakes</h2>
    ${mc.slipped.n ? `<p class="caption" style="margin:0 4px 10px">Trades with a mistake made ${usd(mc.slipped.pnl, { cents: false })} over ${mc.slipped.n} trades. Clean trades made ${usd(mc.clean.pnl, { cents: false })} over ${mc.clean.n}.</p>` : ""}
    ${bars(breakdown(list, "mistake"))}
    <h2 class="section">How you felt</h2>
    ${bars(breakdown(list, "emotion"))}
    <h2 class="section">Confidence</h2>
    ${bars(breakdown(list, "confidence"))}`,
  };
}

// Weekly: each week's numbers made for you, with a short reflection you can save.
function weekly(list) {
  if (!list.length) return empty;
  const ws = weeks(list);
  const done = new Map(app.reviews.map((r) => [r.week, r]));
  const thisWeek = weekOf(isoDate());
  const endOf = (w) => {
    const d = new Date(w + "T12:00");
    d.setDate(d.getDate() + 6);
    return isoDate(d);
  };
  return {
    html: `
    <p class="caption" style="margin:6px 4px 12px">Each week is added up for you. Open one to note what worked and what to focus on next.</p>
    <div class="list">${ws
      .map((w) => {
        const r = done.get(w.week);
        return `<button class="item" data-week="${w.week}">
          <div class="grow"><div class="row"><span class="title">${niceDate(w.week)} to ${niceDate(endOf(w.week))}</span>${r?.reviewed ? `<span class="pill s-funded">Reviewed</span>` : w.week === thisWeek ? `<span class="pill">This week</span>` : ""}</div>
          <div class="meta ellipsis">${w.n} trades · ${w.days} days · ${pct(w.winRate)} W${w.topMistake ? " · " + esc(w.topMistake.key) : ""}${w.gambles ? ` · ${w.gambles} gambles` : ""}</div></div>
          <div class="end"><div class="num ${cls(w.net)}" style="font-weight:600">${usd(w.net, { cents: false })}</div></div></button>`;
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
      ${stat("Net", `<span class="${cls(w.net)}">${usd(w.net, { cents: false })}</span>`, `${w.n} trades · ${w.days} days`)}
      ${stat("Win rate", pct(w.winRate), w.broke ? `${w.broke} trades off plan` : "None marked off plan")}
      ${stat("Best setup", w.bestSetup ? esc(w.bestSetup.key) : "—", w.bestSetup ? usd(w.bestSetup.net, { cents: false }) : "Tag setups to see this")}
      ${stat("Costliest mistake", w.topMistake ? esc(w.topMistake.key) : "None", w.topMistake ? usd(w.topMistake.net, { cents: false }) : "")}
    </div>
    ${w.gambles ? `<p class="caption">${w.gambles} gambles made ${usd(w.gambleNet, { cents: false })}.</p>` : ""}
    <div class="form-group">
      <div class="field stack"><label for="wr-a">What worked</label><textarea id="wr-a" name="worked" rows="2">${esc(r.worked || "")}</textarea></div>
      <div class="field stack"><label for="wr-b">What needs work</label><textarea id="wr-b" name="needsWork" rows="2">${esc(r.needsWork || "")}</textarea></div>
      <div class="field stack"><label for="wr-c">Biggest lesson</label><textarea id="wr-c" name="lesson" rows="2">${esc(r.lesson || "")}</textarea></div>
      <div class="field stack"><label for="wr-d">Focus next week</label><textarea id="wr-d" name="focus" rows="2">${esc(r.focus || "")}</textarea></div>
      <div class="field"><label for="wr-e">Week reviewed</label><span class="grow"></span><input id="wr-e" name="reviewed" type="checkbox" class="toggle" ${r.reviewed || !r.updatedAt ? "checked" : ""}></div>
    </div>
    <h2 class="section">Trades</h2>
    <div class="list">${w.trades
      .slice()
      .sort((a, b) => (b.date + (b.entryTime || b.exitTime || "")).localeCompare(a.date + (a.entryTime || a.exitTime || "")))
      .map((t) => `<button type="button" class="item" data-trade="${esc(t.id)}"><div class="grow"><div class="title">${esc(t.instrument || "—")} ${esc(t.dir || "")}</div><div class="meta">${niceDate(t.date)} ${esc(t.entryTime || t.exitTime || "")}</div></div><div class="end num ${cls(t.netPnl)}">${usd(t.netPnl)}</div></button>`)
      .join("")}</div>`;
  openSheet({
    title: "Week of " + niceDate(week),
    body,
    onDone: async () => {
      const el = body.elements;
      await saveRecords([{ ...r, worked: el.worked.value, needsWork: el.needsWork.value, lesson: el.lesson.value, focus: el.focus.value, reviewed: el.reviewed.checked }]);
      toast("Week saved");
    },
  });
}

// Compare: two to four accounts side by side, with their curves on one chart.
function compare() {
  if (!app.accounts.length) return { html: `<div class="empty"><h3>No accounts yet</h3><p>Add accounts to compare them.</p></div>` };
  if (!ui.compare) ui.compare = app.accounts.filter((a) => ACTIVE.has(a.status)).slice(0, 3).map((a) => a.id);
  const picked = ui.compare.map((id) => app.accounts.find((a) => a.id === id)).filter(Boolean);
  const m = picked.map((a) => ({ a, m: accountMetrics(a, app.trades, app.txns), s: summarize(app.enriched.filter((t) => t._acc?.id === a.id)) }));
  const row = (label, fn) => `<tr><th>${label}</th>${m.map((x) => `<td>${fn(x)}</td>`).join("")}</tr>`;
  const stage = { eval: "Evaluation", funded: "Funded", live: "Live" };
  return {
    html: `
    <div class="row between" style="margin:6px 2px 10px"><span class="small muted">${picked.length} of ${app.accounts.length} accounts</span><button class="btn small" data-pick-compare>Choose</button></div>
    ${picked.length ? `<div class="card compare-wrap"><table class="compare">
      <thead><tr><th></th>${m.map((x) => `<th>${esc(accountName(x.a))}</th>`).join("")}</tr></thead>
      <tbody>
        ${row("Stage", (x) => stage[x.m.phase] || "—")}
        ${row("Balance", (x) => usd0(x.m.balance))}
        ${row("To target", (x) => (x.m.targetPct != null ? pct(Math.min(1, x.m.targetPct) * 100) : "—"))}
        ${row("Today", (x) => `<span class="${cls(x.m.todayPnl)}">${usd0(x.m.todayPnl)}</span>`)}
        ${row("Daily loss left", (x) => (x.m.dllRoom != null ? usd0(x.m.dllRoom) : "—"))}
        ${row("Drawdown left", (x) => (x.m.room != null ? `<span class="${x.m.roomPct < 0.3 ? "neg" : ""}">${usd0(x.m.room)}</span>` : "—"))}
        ${row("Net P&amp;L", (x) => `<span class="${cls(x.s.net)}">${usd0(x.s.net)}</span>`)}
        ${row("Trades", (x) => x.s.total)}
        ${row("Win rate", (x) => pct(x.s.winRate))}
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
  body.innerHTML = `<p class="caption" style="margin-top:0">Pick two to four.</p>${chips(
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

// Money: fees, payouts and the net, by month, across every account.
function money() {
  const c = cashSummary(app.txns);
  const months = cashByMonth(app.txns, INCOME);
  const recent = app.txns.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  const name = (id) => {
    const a = app.accounts.find((x) => x.id === id);
    return a ? accountName(a) : "General";
  };
  return {
    html: `
    <div class="grid four" style="margin-top:6px">
      ${stat("Net cash", `<span class="${cls(c.net)}">${usd(c.net, { cents: false })}</span>`, "Payouts and refunds minus costs")}
      ${stat("Money in", `<span class="pos">${usd0(c.received)}</span>`, c.pending ? `${usd0(c.pending)} payout pending` : "Payouts and refunds")}
      ${stat("Money out", `<span class="neg">${usd0(c.spent)}</span>`, "Fees, resets and data")}
      ${stat("Accounts bought", String(app.accounts.filter((a) => a.firm && a.firm !== "personal" && a.firm !== "paper").length), "Prop accounts")}
    </div>
    <div class="card" style="margin-top:12px"><div class="small muted" style="margin-bottom:10px">Last 12 months</div><div class="chart-box"><canvas data-money-chart></canvas></div></div>
    <div class="row between" style="margin:22px 2px 8px"><h2 class="section" style="margin:0">History</h2><button class="btn small" data-add-txn>Add</button></div>
    ${recent.length ? `<div class="list">${recent
      .map(
        (t) => `<div class="item"><div class="grow"><div class="title">${esc(t.type)}${t.pending ? ` <span class="pill">Pending</span>` : ""}</div><div class="meta ellipsis">${niceDate(t.date)} · ${esc(name(t.accountId))}${t.note ? " · " + esc(t.note) : ""}</div></div>
        <div class="end num ${INCOME.has(t.type) ? "pos" : "neg"}" style="font-weight:600">${INCOME.has(t.type) ? "+" : "−"}${usd(t.amount, { sign: false })}</div></div>`,
      )
      .join("")}</div>` : `<div class="empty"><p>No fees or payouts logged yet.</p></div>`}`,
    after(root) {
      const canvas = root.querySelector("[data-money-chart]");
      if (canvas) inOutChart(canvas, months.map((r) => r.month.slice(2).replace("-", "/")), months.map((r) => +r.income.toFixed(2)), months.map((r) => +r.spend.toFixed(2)));
    },
  };
}
