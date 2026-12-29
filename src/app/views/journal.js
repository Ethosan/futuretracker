import { displayPrice } from "../execution.js";
import { countsAsTrade } from "../../trade.js";
import { summarize } from "../../stats.js";
import { shareResults } from "../sheets/results.js";
import { controls, replayPlayer } from "../replay.js";
import { attachChart } from "../sheets/card-chart.js";
import { cardFacts } from "../card.js";
import { drawChart, reviewWindow } from "../candles.js";
// Trades screen, trade rows, the trade view and the one-row filter bar.
import { openTradeCard } from "../sheets/share.js";
import { app, journalKey, setFilters } from "../store.js";
import { tradingToday } from "../market.js";
import { applyFilters, activeFilterCount, isGamble, RANGES, dailySeries, adherenceOf, groupCopies } from "../analytics.js";
import { accountName } from "../model.js";
import { isoDate, duration, splitList } from "../../format.js";
import { minutesBetween, rMultipleOf } from "../../trade.js";
import { esc, usd as dollars, money as amount, cls, icon, niceDate, compact as shortAmount, openSheet } from "../ui.js";
import { openTradeSheet, stamp } from "../sheets/trade.js";
import { openFilterSheet } from "../sheets/filters.js";
import { openQuickTag } from "../sheets/quicktag.js";
import { openDaySheet, dayNote, hasNote } from "../sheets/day.js";
import { formatDate } from "../../intl.js";
import { showImage } from "../../screenshots.js";

const masked = format => (...args) => app.hideMoney ? "•••" : format(...args);
const usd = masked(dollars), money = masked(amount), compact = masked(shortAmount);

// One row: a date chip and a filter button with a count. Gambles live in the filter sheet.
export function filterBar(extra = "") {
  const f = app.filters;
  const n = activeFilterCount(f) - (f.range && f.range !== "all" ? 1 : 0);
  const rangeId = typeof f.range === "object" ? "custom" : f.range || "all";
  return `<div class="filterbar one">
    ${extra}
    <label class="chip-select"><select data-range-select aria-label="Dates">${RANGES.map((r) => `<option value="${r.id}" ${rangeId === r.id ? "selected" : ""}>${r.id === "all" ? "All time" : r.label}</option>`).join("")}<option value="custom" ${rangeId === "custom" ? "selected" : ""}>Custom…</option></select></label>
    <button class="chip-btn" data-open-filter aria-label="Filters">${icon("filter")}${n ? `<span class="count">${n}</span>` : ""}</button>
  </div>`;
}

const when = (t) => t.entryTime || t.exitTime || "";

export function tradeRow(t) {
  return `<div class="quick-share"><button class="item trade" data-trade="${esc(t.id)}">
    <span class="dir ${t.dir === "Short" ? "short" : t.dir === "Long" ? "long" : ""}" aria-label="${esc(t.dir || "")}">${t.dir === "Short" ? "▼" : t.dir === "Long" ? "▲" : "·"}</span>
    <span class="grow wraps"><b>${esc(t.instrument || "—")}</b>${countsAsTrade(t) ? "" : '<i class="bt-tag">P&amp;L only</i>'}${t._bt ? `<i class="bt-tag">Test</i>` : ""}${isGamble(t) ? `<i class="gdot" title="Gamble"></i>` : ""} <span class="faint">${!t.entryTime && t.exitTime?"Exit ":""}${esc(when(t))}</span></span>
    <span class="num ${cls(t.netPnl)}" style="font-weight:650">${money(t.netPnl, { sign: true })}</span>
  </button><button class="link" data-share-id="${esc(t.id)}">Share</button></div>`;
}

// Each fill of a trade, when it was scaled in or out.
function legsHtml(t) {
  const en = t.legs?.entry || [];
  const ex = t.legs?.exit || [];
  if (en.length + ex.length < 3) return "";
  const row = (side, l) => `<div class="item"><div class="grow">${side}</div><div class="end num">${esc(l.contracts)} @ ${esc(l.price)}</div></div>`;
  return `<div class="group-label">Fills</div><div class="list">${en.map((l) => row(t.dir === "Short" ? "Sell" : "Buy", l)).join("")}${ex.map((l) => row(t.dir === "Short" ? "Buy" : "Sell", l)).join("")}</div>`;
}

export function shareTrade(id) {
  const t = app.allTrades.find(x => x.id === id);
  if (t) openTradeCard(timedTrade(t), app.demo);
}

function timedTrade(t) {
  return {
    ...t,
    entryAt: t.entryAt || stamp(t.date, t.entryTime),
    exitAt: t.exitAt || stamp(t.date, t.exitTime, t.entryTime),
    assumedZone: !t.entryAt || !t.exitAt,
  };
}

export function openTradeDetail(id) {
  const t = app.allTrades.find((x) => x.id === String(id));
  if (!t) return;
  const r = rMultipleOf(t);
  const hold = minutesBetween(t.entryTime, t.exitTime);
  const plan = adherenceOf(t);
  const tags = [
    ...splitList(t.strat),
    t.grade ? "Grade " + t.grade : "",
    plan === "followed" ? "✓ Plan" : plan === "broke" ? "✗ Plan" : "",
    isGamble(t) ? "Gamble" : "",
    ...(t.emo ? t.emo.split(" + ") : []),
    ...splitList(t.mistake).filter((m) => m !== "None"),
  ].filter(Boolean);
  const rows = [
    ["Account", t._acc ? accountName(t._acc) : t.account],
    ["Contract", t.contract],
    [!t.entryTime && t.exitTime ? "Exit time" : "Time", [t.entryTime, t.exitTime].filter(Boolean).join(" → ")],
    ["Session", t.session],
    ["Entry", t.entry ? displayPrice(t.entry) : ""],
    ["Exit", t.exit ? displayPrice(t.exit) : ""],
    ["Stop / target", [t.stop, t.target].filter(Boolean).join(" / ")],
    ["Planned R:R", t.rr || ""],
    ["Gross / fees", t.commission && Number(t.commission) ? `${usd(Number(String(t.grossPnl).replace(/[$,]/g, "")) || t.netPnl)} / ${usd(-Math.abs(Number(t.commission)))}` : ""],
    ["Location", t.location],
    ["Conditions", t.marketCondition],
    ["Confidence", t.conf ? t.conf + " / 5" : ""],
    ["Copy trader", t.ct],
  ].filter(([, v]) => v);
  const text = [
    ["Why", t.thesis],
    ["What happened", t.post],
    ["What went right", t.right],
    ["Lesson", t.lesson],
    ["Notes", t.notes],
  ].filter(([, v]) => v);
  const accountTrades = app.allTrades.filter(x => x.account === t.account && !!x._bt === !!t._bt);
  const related = accountTrades.filter(x => x.date === t.date);
  const monday = new Date(t.date + "T00:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const week = accountTrades.filter(countsAsTrade).filter(x => {
    const elapsed = Date.parse(x.date) - monday.getTime();
    return elapsed >= 0 && elapsed < 7 * 86400000;
  }).sort((a,b) => a.date.localeCompare(b.date));
  const sessionCount = related.filter(countsAsTrade).length;
  const mistakes = related.filter(x => countsAsTrade(x) && x.mistake && x.mistake !== "None");
  const body = `
    <div class="td-head">
      <div class="v num ${cls(t.netPnl)}">${usd(t.netPnl)}</div>
      <div class="td-sub td-summary">${countsAsTrade(t) ? "" : "P&amp;L only &middot; "}<span class="dir ${t.dir === "Short" ? "short" : "long"}">${t.dir === "Short" ? "▼" : "▲"}</span> ${esc([t.instrument,t.dir,t.contracts ? "× "+t.contracts : ""].filter(Boolean).join(" "))}${r != null && isFinite(r) ? ` · <b>${(r >= 0 ? "+" : "") + r.toFixed(2)}R</b>` : ""}${hold != null ? ` · ${esc(duration(hold))}` : ""}</div>
    </div>
    <div class="card trade-facts"><dl class="kv">${rows.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></div>
    <canvas data-review-chart hidden width="1000" height="510" style="width:100%" aria-label="Trade candles"></canvas>
    <div data-view-tools hidden>
      ${controls}
      <div class="row">
        <button class="btn small" data-zoom-out aria-label="Zoom out">−</button>
        <button class="btn small" data-fit>Fit</button>
        <button class="btn small" data-zoom-in aria-label="Zoom in">+</button>
        <label><input type="checkbox" data-marks checked> Fills</label>
        <label hidden><input type="checkbox" data-levels checked> Risk levels</label>
      </div>
      <p class="form-note" data-range></p>
    </div>
    <details class="fold" data-bars hidden></details>
    <p class="form-note" data-chart-note></p>
    ${tags.length ? `<div class="chips wrap tags">${tags.map((x) => `<span class="chip static">${esc(x)}</span>`).join("")}</div>` : ""}
    ${splitList(t.signals).length ? `<div class="chips wrap tags sig-tags" aria-label="Signals">${splitList(t.signals).map((x) => `<span class="chip static sig">${esc(x)}</span>`).join("")}</div>` : ""}
    ${t.chart && /^https:\/\//.test(t.chart) ? `<a href="${esc(t.chart)}" target="_blank" rel="noopener noreferrer"><img src="${esc(t.chart)}" alt="Chart for this trade" class="td-chart" loading="lazy"></a>` : t.chart ? `<img alt="Chart for this trade" class="td-chart" data-shot>` : ""}
    ${legsHtml(t)}
    ${text.length ? `<details class="fold"><summary>Trade notes</summary>${text.map(([k,v])=>`<div class="group-label">${esc(k)}</div><div class="card" style="white-space:pre-wrap">${esc(v)}</div>`).join("")}</details>` : ""}
    ${related.length > 1 ? `<details class="fold"><summary>Session · ${sessionCount} ${sessionCount === 1 ? "trade" : "trades"} · ${usd(related.reduce((n,x) => n + Number(x.netPnl),0))}</summary>
      <p class="form-note">${mistakes.length} with mistakes · ${usd(mistakes.reduce((n,x) => n + Number(x.netPnl),0))}</p>
      ${related.map(x => `<button class="item" data-trade="${esc(x.id)}">${esc([when(x),x.instrument,x.dir,countsAsTrade(x) ? x.mistake || x.strat : "P&L only",x.emo].filter(Boolean).join(" · "))} ${usd(x.netPnl)}</button>`).join("")}</details>` : ""}
    ${week.length ? `<details class="fold"><summary>Week · ${week.filter(x=>adherenceOf(x)==="followed").length} of ${week.length} marked on plan</summary>
      ${week.map(x=>`<button class="item" data-trade="${esc(x.id)}"><span class="wraps">${esc([niceDate(x.date),x.strat,x.emo,x.lesson].filter(Boolean).join(" · "))}</span></button>`).join("")}</details>` : ""}
    <button class="btn trade-share" data-card>Share trade</button>
  `;
  const detail = openSheet({ title: niceDate(t.date), body, cancelLabel: "Close", doneLabel: "Edit", onDone: () => setTimeout(() => openTradeSheet(t), 50) });
  const shot = detail.querySelector("[data-shot]");
  if (shot) showImage(shot, t.chart);
  const timed = timedTrade(t);
  const facts = cardFacts(t, app.demo);
  const canvas = detail.querySelector("[data-review-chart]");
  const tools = detail.querySelector("[data-view-tools]");
  const get = name => tools.querySelector("[data-" + name + "]");
  const sign = t.dir === "Long" ? 1 : -1;
  const levels = [Number(t.stop), Number(t.target)].filter((v,i) =>
    Number.isFinite(v) && v > 0 && (v - facts.entry) * sign * (i ? 1 : -1) > 0);
  get("levels").parentElement.hidden = !levels.length;
  let zoom = 1, center, drag;
  const player = replayPlayer(detail, canvas, timed, facts, redraw);
  function redraw() {
    const chart = facts.chart;
    canvas.hidden = tools.hidden = !chart || !!app.hideMoney;
    if (canvas.hidden) return;
    const playing = player.render(get("levels").checked ? levels : [],get("marks").checked);
    for (const name of ["zoom-in","zoom-out","fit","range"]) get(name).hidden = playing;
    if (playing) {
      canvas.style.touchAction="auto";
      canvas.style.cursor="default";
      drag=null;
      return;
    }
    const n = chart.bars.length;
    const view = reviewWindow(n, zoom, center ?? n / 2);
    center = view.first + view.count / 2;
    get("zoom-out").disabled = view.count === n;
    get("zoom-in").disabled = view.count <= 5;
    canvas.style.touchAction = view.count < n ? "pan-y" : "auto";
    canvas.style.cursor = view.count < n ? "grab" : "default";
    get("range").textContent = [view.count < n ? "Drag to pan" : "Full chart",
      get("levels").checked && levels.length ? levels.map(v => (v === Number(t.stop) ? "Stop " : "Target ") + v).join(" · ") : ""].filter(Boolean).join(" · ");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#071220";
    ctx.fillRect(0,0,1000,510);
    drawChart(ctx, chart, facts, 70, 70, 860, 370, {
      ...view, marks:get("marks").checked, direction:t.dir, levels:get("levels").checked ? levels : [],
    });
  }
  function fit() { zoom = 1; center = drag = null; redraw(); }
  get("fit").onclick = fit;
  get("zoom-in").onclick = () => { zoom *= 1.5; redraw(); };
  get("zoom-out").onclick = () => { zoom = Math.max(1,zoom / 1.5); redraw(); };
  tools.onchange = redraw;
  canvas.onpointerdown = e => {
    if (get("fit").hidden || zoom === 1 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x:e.clientX, center };
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    const { count } = reviewWindow(facts.chart.bars.length,zoom,center);
    center = drag.center - (e.clientX - drag.x) * count / (canvas.clientWidth * .86);
    redraw();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  attachChart(detail, timed, facts, app.demo ? "demo" : journalKey(), data => { player.reset(data); fit(); });
  detail.querySelector("[data-card]").onclick = () => openTradeCard(timed, app.demo);
  return detail;
}

export function banners(s) {
  const out = [];
  if (app.loadError === "signin") out.push(`<div class="banner warn"><div class="grow">Google sign-in expired. Showing the saved copy.</div><button class="btn small" data-signin>Sign in</button></div>`);
  else if (app.loadError) out.push(`<div class="banner warn">Couldn't load trades: ${esc(app.loadError)}</div>`);
  if (s.meta === "old-script") out.push(`<div class="banner warn"><div class="grow">Update your Apps Script to sync accounts.</div><a class="btn small" href="#settings">How</a></div>`);
  if (s.meta === "offline" || s.meta === "error") out.push(`<div class="sync-line"><span class="grow">Couldn't reach your sheet. Your changes are saved on this phone and will sync when you're back online.</span><button class="btn small" data-retry>Retry</button></div>`);
  return out.join("");
}

// The trade log can be read six ways. List is one row per trade with the columns you pick.
const VIEWS = [["list", "List"], ["days", "Days"], ["months", "Months"], ["symbols", "Symbols"], ["cal", "Calendar"], ["year", "Year"]];
const SOURCES = [["live", "Live"], ["bt", "Backtest"], ["all", "All"]];
// Columns the List view can show, beyond the symbol and the P&L that are always there.
export const LOG_COLUMNS = [
  ["date", "Date", (t) => niceDate(t.date)],
  ["time", "Time", (t) => !t.entryTime && t.exitTime ? "Exit " + t.exitTime : when(t)],
  ["entry", "Entry", (t) => t.entry ? displayPrice(t.entry) : ""],
  ["exit", "Exit", (t) => t.exit ? displayPrice(t.exit) : ""],
  ["account", "Account", (t) => (t._acc ? accountName(t._acc) : t.account || "")],
  ["side", "Side", (t) => t.dir || ""],
  ["size", "Size", (t) => t.contracts || ""],
  ["session", "Session", (t) => t.session || ""],
  ["setup", "Setup", (t) => splitList(t.strat).join(", ")],
  ["signals", "Signals", (t) => splitList(t.signals).join(", ")],
  ["r", "R", (t) => {
    const r = rMultipleOf(t);
    return r == null || !isFinite(r) ? "" : (r > 0 ? "+" : "") + r.toFixed(1) + "R";
  }],
  ["fees", "Fees", (t) => (Number(t.commission) ? usd(-Math.abs(Number(t.commission))) : "")],
  ["hold", "Held", (t) => {
    const m = minutesBetween(t.entryTime, t.exitTime);
    return m ? duration(m) : "";
  }],
  ["grade", "Grade", (t) => t.grade || ""],
];
const DEFAULT_COLS = ["date", "time", "side", "size", "entry", "exit", "account"];
const pref = (k, d) => {
  try {
    return localStorage.getItem(k) || d;
  } catch {
    return d;
  }
};
const keep = (k, v) => {
  if (!app.demo) try {
    localStorage.setItem(k, v);
  } catch {}
};
export const logColumns = () => {
  const saved = pref("tj2_log_cols", "");
  return saved ? saved.split(",").filter((k) => LOG_COLUMNS.some((c) => c[0] === k)) : DEFAULT_COLS;
};
let tradesMode = pref("tj2_log_view", "days");
let source = pref("tj2_log_source", "live");
let calMonth = null;
let calYear = null;
// Search, sort and result filter for the trade log; they last until you leave the app.
const log = { q: "", sort: "date", result: "all" };
const SORTS = [["date", "Date"], ["pnl", "P&L"], ["r", "R"]];
const RESULTS = [["all", "All"], ["win", "Wins"], ["loss", "Losses"], ["be", "Even"]];
const matches = (t, q) => [t.instrument, t.contract, t.strat, t.signals, t.notes, t.thesis, t.lesson, t.mistake, t.account, t._acc ? accountName(t._acc) : "", t.session].join(" ").toLowerCase().includes(q);
function refine(list) {
  const q = log.q.trim().toLowerCase();
  let out = q ? list.filter((t) => matches(t, q)) : list;
  if (log.result === "win") out = out.filter((t) => t.netPnl > 0);
  else if (log.result === "loss") out = out.filter((t) => t.netPnl < 0);
  else if (log.result === "be") out = out.filter((t) => t.netPnl === 0);
  if (log.sort === "pnl") out = [...out].sort((a, b) => b.netPnl - a.netPnl);
  else if (log.sort === "r") out = [...out].sort((a, b) => (rMultipleOf(b) ?? -1e9) - (rMultipleOf(a) ?? -1e9));
  return out;
}
const sourceList = () => (source === "bt" ? app.backtests : source === "all" ? app.allTrades : app.enriched) || [];

export function renderTrades(root) {
  if (!VIEWS.some((v) => v[0] === tradesMode)) tradesMode = "days";
  const list = refine(applyFilters(sourceList(), app.filters).sort((a, b) => (b.date + when(b)).localeCompare(a.date + when(a))));
  const listTools = ["list", "days"].includes(tradesMode);
  const untagged = list.filter((t) => countsAsTrade(t) && !t.strat && !t._bt).length;
  const btCount = app.backtests?.length || 0;
  const sources = `<div class="seg inline src-seg" data-source>${SOURCES.map(([v, l]) => `<button type="button" data-src="${v}" aria-pressed="${source === v}">${l}${v === "bt" && btCount ? ` <span class="faint">${btCount}</span>` : ""}</button>`).join("")}</div>`;
  root.innerHTML = `
    <div class="topbar trades-head"><div><h1>Trades</h1></div><button class="chip" data-mask aria-pressed="${!!app.hideMoney}">${app.hideMoney ? "Show" : "Hide"} P&amp;L</button><nav aria-label="Trade actions"><a class="chip" href="#connections">Import</a><a class="chip" href="#connections/TradeSystem">Paste TradeSystem</a>${untagged ? `<button class="chip tag-chip" data-quicktag>${untagged} to tag</button>` : ""}</nav></div>
    <nav class="tabs log-tabs" aria-label="Trade log views">${VIEWS.map(([v, l]) => `<button data-m="${v}" aria-pressed="${tradesMode === v}">${l}</button>`).join("")}</nav>
    ${filterBar(sources)}
    ${source !== "live" ? liveVsBacktest() : ""}
    ${listTools ? `<div class="log-tools"><div class="log-search-row"><label class="log-search">${icon("search")}<input type="search" data-log-q placeholder="Search trades" value="${esc(log.q)}" aria-label="Search trades"></label><button type="button" class="chip-btn" data-sort-toggle aria-expanded="${log.sort !== 'date' || log.result !== 'all'}">Sort &amp; filter</button></div>
      <div class="log-tool-row" ${log.sort === "date" && log.result === "all" ? "hidden" : ""}><div class="seg inline" data-sort aria-label="Sort">${SORTS.map(([v, l]) => `<button type="button" data-sortby="${v}" aria-pressed="${log.sort === v}">${l}</button>`).join("")}</div><div class="seg inline" data-result aria-label="Result">${RESULTS.map(([v, l]) => `<button type="button" data-res="${v}" aria-pressed="${log.result === v}">${l}</button>`).join("")}</div></div></div>` : ""}
    ${list.length && listTools ? statStrip(list) : ""}
    <div data-body></div>`;
  const bodyEl = root.querySelector("[data-body]");
  const empty = source === "bt" && !btCount
    ? `<div class="panel empty"><h3>No backtests yet</h3><p class="muted">Switch a trade to Backtest when you log it, or add a paper account. Backtests never count toward your real P&amp;L.</p><button class="btn" data-log-bt>Log a backtest</button></div>`
    : app.allTrades.length ? `<div class="f-empty">No trades match these filters</div>` : `<div class="panel empty"><h3>No trades yet</h3><p class="muted">Tap + to log one, or connect the extension in More.</p></div>`;
  if (tradesMode === "cal") bodyEl.innerHTML = calendar(list);
  else if (tradesMode === "year") bodyEl.innerHTML = yearView(list);
  else if (!list.length) bodyEl.innerHTML = empty;
  else if (tradesMode === "list") bodyEl.innerHTML = logTable(list);
  else if (tradesMode === "months") bodyEl.innerHTML = monthRows(list);
  else if (tradesMode === "symbols") bodyEl.innerHTML = symbolRows(list);
  else bodyEl.innerHTML = groupedList(list);
  root.querySelector(".log-tabs [aria-pressed=true]")?.scrollIntoView?.({ inline: "center", block: "nearest" });
  // Typing filters as you go; the box keeps focus and the caret stays where it was.
  root.querySelector("[data-log-q]")?.addEventListener("input", (e) => {
    log.q = e.target.value;
    const pos = e.target.selectionStart;
    renderTrades(root);
    const box = root.querySelector("[data-log-q]");
    box?.focus();
    box?.setSelectionRange(pos, pos);
  });
  root.onchange = (e) => {
    if (e.target.matches("[data-group-copies]")) {
      if (!app.demo) try {
        localStorage.setItem("tj2_group_copies", e.target.checked ? "on" : "off");
      } catch {}
      renderTrades(root);
    }
  };
  root.onclick = (e) => {
    const toggle = e.target.closest("[data-sort-toggle]");
    if (toggle) {
      const row = root.querySelector(".log-tool-row");
      row.hidden = !row.hidden;
      toggle.setAttribute("aria-expanded",String(!row.hidden));
      return;
    }
    if (e.target.closest("[data-mask]")) {
      app.hideMoney = !app.hideMoney;
      renderTrades(root);
      root.querySelector("[data-mask]").focus();
      return;
    }
    if (e.target.closest("[data-copy-toggle]")) return;
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (m) {
      tradesMode = m;
      keep("tj2_log_view", m);
      return renderTrades(root);
    }
    const src = e.target.closest("[data-src]")?.dataset.src;
    if (src) {
      source = src;
      keep("tj2_log_source", src);
      return renderTrades(root);
    }
    if (e.target.closest("[data-log-bt]")) return openTradeSheet(null, { backtest: true });
    const sb = e.target.closest("[data-sortby]")?.dataset.sortby;
    if (sb) return ((log.sort = sb), renderTrades(root));
    const res = e.target.closest("[data-res]")?.dataset.res;
    if (res) return ((log.result = res), renderTrades(root));
    if (e.target.closest("[data-cols]")) return openColumns(() => renderTrades(root));
    const sym = e.target.closest("[data-symbol]")?.dataset.symbol;
    if (sym) {
      setFilters({ instruments: [sym] });
      tradesMode = "days";
      return renderTrades(root);
    }
    if (e.target.closest("[data-quicktag]")) return openQuickTag(list);
    const nav = e.target.closest("[data-cal]");
    if (nav) {
      const [y, mo] = calMonth.split("-").map(Number);
      calMonth = isoDate(new Date(y, mo - 1 + Number(nav.dataset.cal), 1)).slice(0, 7);
      return renderTrades(root);
    }
    const yr = e.target.closest("[data-yr]");
    if (yr) {
      calYear = String(Number(calYear) + Number(yr.dataset.yr));
      return renderTrades(root);
    }
    const mon = e.target.closest("[data-month]");
    if (mon) {
      calMonth = mon.dataset.month;
      tradesMode = "cal";
      return renderTrades(root);
    }
    const wk = e.target.closest("[data-weekof]");
    if (wk) {
      const from = wk.dataset.weekof;
      const end = new Date(from + "T12:00");
      end.setDate(end.getDate() + 6);
      const ts = list.filter((t) => t.date >= from && t.date <= isoDate(end));
      if (ts.length) return openSheet({ title: "Week of " + niceDate(from), cancelLabel: "Close", body: `<div class="list" style="margin-top:12px">${ts.map(tradeRow).join("")}</div>` });
    }
    const shareDay = e.target.closest("[data-share-day]");
    if (shareDay) return shareResults({ end: shareDay.dataset.shareDay, backtest: source === "bt" });
    const day = e.target.closest("[data-day]");
    if (day) {
      const dayTrades = list.filter((t) => t.date === day.dataset.day);
      const iso = day.dataset.day;
      const n = dayNote(iso);
      const noteBtn = `<button type="button" class="item day-note-btn" data-open-note><div class="grow"><div class="title">Day note</div><div class="meta">${hasNote(n) ? esc([n.grade && "Grade " + n.grade, n.satOut && "Sat out", (n.review || n.plan || "").split("\n")[0]].filter(Boolean).join(" · ")) : "Add your plan or how it went"}</div></div></button>`;
      const body = document.createElement("div");
      body.innerHTML = `<div class="list" style="margin-top:12px">${noteBtn}</div>${dayTrades.length ? `<div class="list" style="margin-top:12px">${dayTrades.map(tradeRow).join("")}</div>` : `<button type="button" class="btn block" style="margin-top:12px" data-log-day>Log a trade this day</button>`}`;
      const sh = openSheet({ title: niceDate(iso), cancelLabel: "Close", body });
      body.addEventListener("click", (ev) => {
        if (ev.target.closest("[data-open-note]")) (sh.close(), setTimeout(() => openDaySheet(iso), 50));
        if (ev.target.closest("[data-log-day]")) (sh.close(), setTimeout(() => openTradeSheet(null, { date: iso }), 50));
      });
    }
  };
}

// Copied trades show as one line with the accounts inside; a switch shows every fill instead.
export const groupingOn = () => {
  try {
    return localStorage.getItem("tj2_group_copies") !== "off";
  } catch {
    return true;
  }
};
export function copyRow(g) {
  const t = g.first;
  return `<div class="copy-item" data-copy="${esc(g.key)}"><button type="button" class="item trade copy-row" data-copy-toggle aria-expanded="false">
    <span class="ls ${t.dir === "Short" ? "short" : "long"}" aria-hidden="true">${t.dir === "Short" ? "S" : "L"}</span>
    <span class="grow"><b>${esc(t.instrument || "—")} ${esc((t.dir || "").toLowerCase())}</b><span class="cp-sub">${esc(when(t))}, copied to ${g.n} accounts</span></span>
    <span class="cp-money"><b class="num ${cls(g.total)}">${money(g.total, { sign: true })}</b><span class="num">${money(g.each, { sign: true })} each</span></span>
  </button><div class="collapse"><div class="collapse-in"><div class="cp-list">${g.trades.map((x) => `<div class="quick-share"><button class="item trade" data-trade="${esc(x.id)}"><span class="grow wraps">${esc(x._acc ? accountName(x._acc) : x.account || "Live")}</span><span class="num ${cls(x.netPnl)}" style="font-weight:600">${money(x.netPnl, { sign: true })}</span></button><button class="link" data-share-id="${esc(x.id)}">Share</button></div>`).join("")}</div></div></div></div>`;
}
export const rowsFor = (list) => (groupingOn() ? groupCopies(list).map((x) => (x.kind === "group" ? copyRow(x) : tradeRow(x.t))) : list.map(tradeRow)).join("");

function groupedList(list) {
  const days = new Map();
  for (const t of list.slice(0, 600)) (days.get(t.date) || days.set(t.date, []).get(t.date)).push(t);
  let html = `<label class="toggle-row copy-switch"><span class="grow">Group copied trades</span><input type="checkbox" class="toggle" data-group-copies ${groupingOn() ? "checked" : ""}></label>`;
  for (const [d, ts] of days) {
    const sum = ts.reduce((s, t) => s + t.netPnl, 0);
    html += `<div class="day-head"><span>${esc(niceDate(d))}</span><button class="link" data-share-day="${esc(d)}">Share day</button><span class="num ${cls(sum)}">${money(sum, { sign: true })}</span></div><div class="list">${rowsFor(ts)}</div>`;
  }
  return html;
}

// A month, with each week's total in a thin column on the right.
function calendar(list) {
  calMonth ||= list[0]?.date?.slice(0, 7) || isoDate().slice(0, 7);
  const [y, m] = calMonth.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysIn = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const totals = new Map(dailySeries(list.filter((t) => t.date.startsWith(calMonth))));
  const monthNet = [...totals.values()].reduce((s, v) => s + v, 0);
  const max = Math.max(1, ...[...totals.values()].map(Math.abs));
  const today = tradingToday();
  const cells = ["M", "T", "W", "T", "F", "S", "S", "Wk"].map((d) => `<div class="dow">${d}</div>`);
  const start = new Date(first);
  start.setDate(start.getDate() - offset);
  for (const d = new Date(start); d <= new Date(y, m, 0) || d.getDay() !== 1; d.setDate(d.getDate() + 1)) {
    const iso = isoDate(d);
    if (!iso.startsWith(calMonth)) cells.push(`<div class="day empty"></div>`);
    else {
      const v = totals.get(iso);
      const a = v != null ? 0.12 + 0.5 * (Math.abs(v) / max) : 0;
      const bg = v == null ? "" : `background:color-mix(in srgb, var(--${v >= 0 ? "pos" : "neg"}) ${Math.round(a * 100)}%, var(--bg2))`;
      cells.push(`<button class="day ${iso === today ? "today" : ""}${hasNote(dayNote(iso)) ? " noted" : ""}" data-day="${iso}" style="${bg}" aria-label="${esc(niceDate(iso))}${v != null ? ", " + usd(v) : ""}"><b>${d.getDate()}</b>${v != null ? `<span class="v">${compact(v)}</span>` : ""}</button>`);
    }
    if (d.getDay() === 0) {
      const from = new Date(d);
      from.setDate(from.getDate() - 6);
      let net = 0, any = false;
      for (let i = 0; i < 7; i++) {
        const k = isoDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i));
        if (totals.has(k)) (net += totals.get(k)), (any = true);
      }
      cells.push(`<button class="wk num ${any ? cls(net) : "faint"}" data-weekof="${isoDate(from)}" ${any ? "" : "disabled"}>${any ? compact(net) : ""}</button>`);
    }
  }
  return `<div class="row between" style="margin:8px 2px 10px"><button class="icon-btn" data-cal="-1" aria-label="Previous month">${icon("back")}</button>
    <div style="text-align:center"><div style="font-weight:650">${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div><div class="small num ${cls(monthNet)}">${money(monthNet, { sign: true })}</div></div>
    <button class="icon-btn" data-cal="1" aria-label="Next month">${icon("chev")}</button></div>
    <div class="cal wk">${cells.join("")}</div>`;
}

// A year at a glance: each month's total and a dot for every trading day.
function yearView(list) {
  calYear ||= (list[0]?.date || isoDate()).slice(0, 4);
  const yearTrades = list.filter((t) => t.date.startsWith(calYear));
  const totals = new Map(dailySeries(yearTrades));
  const max = Math.max(1, ...[...totals.values()].map(Math.abs));
  const yearNet = [...totals.values()].reduce((s, v) => s + v, 0);
  let months = "";
  for (let mo = 1; mo <= 12; mo++) {
    const key = `${calYear}-${String(mo).padStart(2, "0")}`;
    const first = new Date(Number(calYear), mo - 1, 1);
    const daysIn = new Date(Number(calYear), mo, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    let dots = "";
    for (let i = 0; i < offset; i++) dots += "<i></i>";
    let net = 0, n = 0;
    for (let d = 1; d <= daysIn; d++) {
      const iso = `${key}-${String(d).padStart(2, "0")}`;
      const v = totals.get(iso);
      if (v == null) dots += `<i class="o"></i>`;
      else {
        net += v;
        n++;
        dots += `<i class="${v >= 0 ? "p" : "n"}" style="--a:${(0.3 + 0.7 * (Math.abs(v) / max)).toFixed(2)}"></i>`;
      }
    }
    months += `<button class="card ym" data-month="${key}"><div class="row between"><b>${formatDate(first, undefined, { month: "short" })}</b><span class="num small ${n ? cls(net) : "faint"}">${n ? compact(net) : "—"}</span></div><div class="dots">${dots}</div></button>`;
  }
  return `<div class="row between" style="margin:8px 2px 10px"><button class="icon-btn" data-yr="-1" aria-label="Previous year">${icon("back")}</button>
    <div style="text-align:center"><div style="font-weight:600">${calYear}</div><div class="small num ${cls(yearNet)}">${money(yearNet, { sign: true })}</div></div>
    <button class="icon-btn" data-yr="1" aria-label="Next year">${icon("chev")}</button></div>
    <div class="year">${months}</div>`;
}

// Trades, win rate, net and average, for what is on screen.
function statStrip(list) {
  const { total: n, net, avg, winRate } = summarize(list);
  return `<div class="log-stats"><div><span>Trades</span><b class="num">${n}</b></div><div><span>Win rate</span><b class="num">${n ? Math.round(winRate) + "%" : "N/A"}</b></div><div><span>Net</span><b class="num ${cls(net)}">${money(net, { sign: true })}</b></div><div><span>Average</span><b class="num ${cls(avg)}">${n ? money(avg, { sign: true }) : "N/A"}</b></div></div>`;
}

// One row per trade. It scrolls sideways when you pick many columns, so nothing is squeezed.
function logTable(list) {
  const cols = logColumns().map((k) => LOG_COLUMNS.find((c) => c[0] === k));
  const rows = list.slice(0, 800).map((t) => `<tr data-trade="${esc(t.id)}"><th scope="row"><b>${esc(t.instrument || "—")}</b>${countsAsTrade(t) ? "" : '<i class="bt-tag">P&amp;L only</i>'}${t._bt ? `<i class="bt-tag">Test</i>` : ""}${isGamble(t) ? `<i class="gdot" title="Gamble"></i>` : ""}</th><td class="num ${cls(t.netPnl)}"><b>${money(t.netPnl, { sign: true })}</b></td>${cols.map((c) => `<td class="${c[0] === "r" || c[0] === "fees" || c[0] === "size" ? "num" : ""}">${esc(String(c[2](t)))}</td>`).join("")}<td><button class="link" data-share-id="${esc(t.id)}">Share</button></td></tr>`).join("");
  const count = list.filter(countsAsTrade).length;
  return `<div class="log-head"><span class="faint">${list.length > 800 ? "Latest 800 of " + list.length : count + (count === 1 ? " trade" : " trades")}</span><button type="button" class="chip-btn" data-cols>${icon("filter")}Columns</button></div>
  <div class="log-wrap"><table class="log-table"><thead><tr><th scope="col">Symbol</th><th scope="col" class="num">P&amp;L</th>${cols.map((c) => `<th scope="col">${esc(c[1])}</th>`).join("")}<th>Card</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function openColumns(onSaved) {
  const on = new Set(logColumns());
  const body = document.createElement("div");
  body.innerHTML = `<p class="muted small" style="margin:10px 2px">Symbol and P&amp;L always show. Pick the rest.</p><div class="list">${LOG_COLUMNS.map(([k, l]) => `<label class="toggle-row"><span class="grow">${esc(l)}</span><input type="checkbox" class="toggle" data-col="${k}" ${on.has(k) ? "checked" : ""}></label>`).join("")}</div>`;
  openSheet({
    title: "Columns",
    body,
    onDone: () => {
      const picked = [...body.querySelectorAll("[data-col]")].filter((x) => x.checked).map((x) => x.dataset.col);
      keep("tj2_log_cols", picked.join(","));
      onSaved();
    },
  });
}

// One row a month: how many trades, win rate and net. Tap to open that month's calendar.
function monthRows(list) {
  const by = new Map();
  for (const t of list) (by.get(t.date.slice(0, 7)) || by.set(t.date.slice(0, 7), []).get(t.date.slice(0, 7))).push(t);
  const max = Math.max(...[...by.values()].map((ts) => Math.abs(ts.reduce((x, t) => x + t.netPnl, 0))), 1);
  return `<div class="list">${[...by].map(([mo, ts]) => {
    const net = ts.reduce((x, t) => x + t.netPnl, 0);
    const stats = summarize(ts);
    const days = new Set(ts.map((t) => t.date)).size;
    const label = formatDate(new Date(mo + "-15T12:00"), "en-US", { month: "long", year: "numeric" });
    return `<button class="item agg-row" data-month="${mo}"><span class="grow"><b>${esc(label)}</b><span class="meta">${stats.total ? stats.total + " trades over " + days + " days, " + Math.round(stats.winRate) + "% won" : "P&amp;L only"}</span><span class="agg-bar ${cls(net)}" style="--w:${Math.max(4, (Math.abs(net) / max) * 100)}%"></span></span><b class="num ${cls(net)}">${money(net, { sign: true })}</b></button>`;
  }).join("")}</div>`;
}

// One row a symbol, best first. Tap to see just that symbol's trades.
function symbolRows(list) {
  const by = new Map();
  for (const t of list) (by.get(t.instrument || "—") || by.set(t.instrument || "—", []).get(t.instrument || "—")).push(t);
  const rows = [...by].map(([sym, ts]) => ({ sym, ts, net: ts.reduce((x, t) => x + t.netPnl, 0) })).sort((a, b) => b.net - a.net);
  const max = Math.max(...rows.map((r) => Math.abs(r.net)), 1);
  return `<div class="list">${rows.map(({ sym, ts, net }) => {
    const stats = summarize(ts);
    return `<button class="item agg-row" data-symbol="${esc(sym)}"><span class="grow"><b>${esc(sym)}</b><span class="meta">${stats.total ? stats.total + " trades, " + Math.round(stats.winRate) + "% won, " + money(stats.avg, { sign: true }) + " a trade" : "P&amp;L only"}</span><span class="agg-bar ${cls(net)}" style="--w:${Math.max(4, (Math.abs(net) / max) * 100)}%"></span></span><b class="num ${cls(net)}">${money(net, { sign: true })}</b></button>`;
  }).join("")}</div>`;
}

// Live against backtest: does the edge you tested hold up with real money? Needs five closed trades of each.
function liveVsBacktest() {
  const side = (ts) => {
    ts = ts.filter(countsAsTrade);
    const n = ts.length;
    const wins = ts.filter((t) => t.netPnl > 0);
    const losses = ts.filter((t) => t.netPnl < 0);
    const won = wins.reduce((x, t) => x + t.netPnl, 0);
    const lost = -losses.reduce((x, t) => x + t.netPnl, 0);
    return { n, rate: n ? wins.length / n : 0, per: n ? (won - lost) / n : 0, pf: lost ? won / lost : won ? Infinity : 0 };
  };
  const L = side(applyFilters(app.enriched, app.filters));
  const B = side(applyFilters(app.backtests || [], app.filters));
  const col = (label, x) =>
    x.n >= 5
      ? `<div class="lvb-col"><span>${label}</span><b class="num">${Math.round(x.rate * 100)}%</b><span class="meta">won of ${x.n}</span><div class="lvb-bar"><i style="width:${Math.round(x.rate * 100)}%"></i></div><span class="meta num ${cls(x.per)}">${money(x.per, { sign: true })} a trade, profit factor ${x.pf === Infinity ? "∞" : x.pf.toFixed(2)}</span></div>`
      : `<div class="lvb-col"><span>${label}</span><b class="num faint">—</b><span class="meta">${x.n ? `${5 - x.n} more to compare` : "None yet"}</span></div>`;
  const gap = L.n >= 5 && B.n >= 5 ? Math.round((L.rate - B.rate) * 100) : null;
  const say = gap == null ? "Close five or more of each to compare them." : Math.abs(gap) <= 5 ? "Your live trading matches your backtests." : gap < 0 ? `Live wins ${-gap} points less often than your backtests.` : `Live wins ${gap} points more often than your backtests.`;
  return `<div class="panel lvb"><div class="lvb-head"><b>Live against backtest</b><span class="meta">${esc(say)}</span></div><div class="lvb-cols">${col("Live", L)}${col("Backtest", B)}</div></div>`;
}
