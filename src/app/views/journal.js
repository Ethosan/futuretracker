// Today and Trades screens.
import { app, setFilters, accountByLabel, syncStatus } from "../store.js";
import { applyFilters, activeFilterCount, isGamble, RANGES, dailySeries } from "../analytics.js";
import { accountMetrics, accountName, ACTIVE, TRADABLE, STATUS, cashSummary } from "../model.js";
import { isoDate, duration } from "../../format.js";
import { minutesBetween, rMultipleOf } from "../../trade.js";
import { esc, usd, usd0, cls, icon, niceDate, compact, pct, openSheet } from "../ui.js";
import { openTradeSheet } from "../sheets/trade.js";
import { openFilterSheet } from "../sheets/filters.js";

export function filterBar() {
  const f = app.filters;
  const n = activeFilterCount(f);
  const rangeId = typeof f.range === "object" ? "custom" : f.range;
  return `<div class="chips" data-filterbar>
    <button class="chip" data-open-filter aria-pressed="${n > 0}">${icon("filter", 'style="width:15px;height:15px;vertical-align:-3px"')} Filter${n ? `<span class="count">${n}</span>` : ""}</button>
    ${RANGES.map((r) => `<button class="chip" data-range="${r.id}" aria-pressed="${rangeId === r.id}">${r.label}</button>`).join("")}
    <button class="chip" data-gamble aria-pressed="${f.gamble !== "include"}">${f.gamble === "exclude" ? "No gambles" : f.gamble === "only" ? "Only gambles" : "Gambles in"}</button>
  </div>`;
}

export function bindFilterBar(root) {
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-filter]")) openFilterSheet();
    const r = e.target.closest("[data-range]");
    if (r) setFilters({ range: r.dataset.range });
    if (e.target.closest("[data-gamble]")) {
      const order = ["include", "exclude", "only"];
      setFilters({ gamble: order[(order.indexOf(app.filters.gamble) + 1) % 3] });
    }
  });
}

export function tradeRow(t) {
  const a = t._acc;
  return `<button class="item" data-trade="${esc(t.id)}">
    <div class="grow">
      <div class="row"><span class="title">${esc(t.instrument || "—")}</span>
        ${t.dir ? `<span class="pill ${t.dir === "Long" ? "long" : "short"}">${esc(t.dir)}</span>` : ""}
        ${isGamble(t) ? `<span class="pill gamble">Gamble</span>` : ""}</div>
      <div class="meta ellipsis">${esc([t.entryTime, a ? accountName(a) : t.account, t.strat?.split(" | ")[0], t.location].filter(Boolean).join(" · "))}</div>
    </div>
    <div class="end"><div class="num ${cls(t.netPnl)}" style="font-weight:600">${usd(t.netPnl)}</div>
      <div class="meta">${t.contracts ? esc(t.contracts) + " ct" : ""}</div></div>
  </button>`;
}

export function openTradeDetail(id) {
  const t = app.enriched.find((x) => x.id === String(id));
  if (!t) return;
  const r = rMultipleOf(t);
  const hold = minutesBetween(t.entryTime, t.exitTime);
  const rows = [
    ["Account", t._acc ? accountName(t._acc) : t.account],
    ["Stage", { eval: "Evaluation", funded: "Funded", live: "Live", none: "—" }[t._phase]],
    ["Date", niceDate(t.date)],
    ["Time", [t.entryTime, t.exitTime].filter(Boolean).join(" → ") + (hold != null ? ` (${duration(hold)})` : "")],
    ["Session", t.session],
    ["Contracts", t.contracts],
    ["Entry → exit", t.entry && t.exit ? `${t.entry} → ${t.exit}` : ""],
    ["Stop / target", [t.stop, t.target].filter(Boolean).join(" / ")],
    ["R multiple", r != null && isFinite(r) ? r.toFixed(2) + "R" : ""],
    ["Location", t.location],
    ["Conditions", t.marketCondition],
    ["Confidence", t.conf ? t.conf + " / 5" : ""],
    ["Feeling", t.emo],
    ["Setup", t.strat],
    ["Mistakes", t.mistake],
    ["Copy trader", t.ct],
  ].filter(([, v]) => v);
  const text = [
    ["Why", t.thesis],
    ["What happened", t.post],
    ["What went right", t.right],
    ["Lesson", t.lesson],
    ["Notes", t.notes],
  ].filter(([, v]) => v);
  const body = `
    <div class="pnl-preview"><div class="v num ${cls(t.netPnl)}">${usd(t.netPnl)}</div>
      <div class="s">${esc(t.instrument)} ${esc(t.dir)}${isGamble(t) ? " · Gamble" : ""}</div></div>
    <div class="card" style="margin-top:12px"><dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></div>
    ${text.map(([k, v]) => `<div class="group-label">${esc(k)}</div><div class="card" style="white-space:pre-wrap">${esc(v)}</div>`).join("")}
    ${t.chart && /^https:\/\//.test(t.chart) ? `<div class="group-label">Chart</div><a href="${esc(t.chart)}" target="_blank" rel="noopener noreferrer"><img src="${esc(t.chart)}" alt="Chart for this trade" style="width:100%;border-radius:12px" loading="lazy"></a>` : ""}
  `;
  const d = openSheet({ title: "Trade", body, cancelLabel: "Close", doneLabel: "Edit", onDone: () => setTimeout(() => openTradeSheet(t), 50) });
  return d;
}

export function renderToday(root) {
  const today = isoDate();
  const all = app.enriched;
  const sum = (list) => list.reduce((s, t) => s + t.netPnl, 0);
  const todays = all.filter((t) => t.date === today);
  const weekStart = (() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return isoDate(d);
  })();
  const monthStart = today.slice(0, 8) + "01";
  const week = all.filter((t) => t.date >= weekStart);
  const month = all.filter((t) => t.date >= monthStart);
  const active = app.accounts.filter((a) => ACTIVE.has(a.status) && a.firm !== "personal");
  const metrics = active.map((a) => ({ a, m: accountMetrics(a, app.trades, app.txns, today) }));
  const attention = metrics.filter((x) => x.m.hints.length);
  const cash = cashSummary(app.txns);
  const last = [...all].sort((x, y) => (y.date + (y.entryTime || "")).localeCompare(x.date + (x.entryTime || ""))).slice(0, 6);
  const counts = {};
  for (const a of app.accounts) counts[a.status] = (counts[a.status] || 0) + 1;
  const s = syncStatus();
  const hello = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening";

  root.innerHTML = `
    <div class="topbar"><div><h1>Today</h1><div class="sub">${esc(hello)} · ${esc(niceDate(today, { weekday: "long", day: "numeric", month: "long" }))}</div></div></div>
    ${banners(s)}
    <div class="grid two">
      <div class="card hero"><div class="label">Today</div><div class="value ${cls(sum(todays))}">${usd(sum(todays))}</div><div class="small muted">${todays.length} trade${todays.length === 1 ? "" : "s"}</div></div>
      <div class="card hero"><div class="label">This week</div><div class="value ${cls(sum(week))}">${usd(sum(week), { cents: false })}</div><div class="small muted">Month ${usd(sum(month), { cents: false })}</div></div>
    </div>
    <div class="grid four" style="margin-top:12px">
      ${stat("In evaluation", (counts.pending || 0) + (counts.eval || 0), counts.pending ? `${counts.pending} not activated` : "")}
      ${stat("Funded", counts.funded || 0, counts.passed ? `${counts.passed} passed, waiting` : "")}
      ${stat("Paid out", usd0(cash.received), cash.pending ? `${usd0(cash.pending)} requested` : "")}
      ${stat("Net after fees", `<span class="${cls(cash.net)}">${usd0(cash.net, true)}</span>`, `${usd0(cash.spent)} spent`)}
    </div>
    ${attention.length ? `<h2 class="section">Needs a look</h2><div class="list">${attention
      .map(({ a, m }) => `<a class="item" href="#account/${a.id}"><div class="grow"><div class="title">${esc(accountName(a))}</div><div class="meta">${esc(m.hints.map((h) => h.text).join(" "))}</div></div>${icon("chev", 'class="chev"')}</a>`)
      .join("")}</div>` : ""}
    <h2 class="section">Accounts <a href="#accounts">See all</a></h2>
    ${metrics.length ? `<div class="grid cards">${metrics.filter(({ a }) => TRADABLE.has(a.status)).slice(0, 6).map(({ a, m }) => accountCard(a, m)).join("")}</div>` : `<div class="card empty"><h3>No prop accounts yet</h3><p>Add your Tradeify, Pace or Lucid accounts to track their rules, payouts and costs.</p><a class="btn primary" href="#accounts/new">Add an account</a></div>`}
    <h2 class="section">Recent trades <a href="#trades">See all</a></h2>
    ${last.length ? `<div class="list">${last.map(tradeRow).join("")}</div>` : `<div class="card empty"><h3>No trades yet</h3><p>Tap + to log your first one.</p></div>`}
  `;
}

export function banners(s) {
  const out = [];
  if (app.loadError === "signin") out.push(`<div class="banner warn"><div class="grow">Google sign-in has expired, so you're seeing the saved copy.</div><button class="btn small" data-signin>Sign in</button></div>`);
  else if (app.loadError) out.push(`<div class="banner warn">Couldn't load trades: ${esc(app.loadError)}</div>`);
  if (s.meta === "old-script") out.push(`<div class="banner warn"><div class="grow">Your Apps Script is an older version, so accounts and payouts are kept on this device only. Paste the new script from Settings to sync them.</div></div>`);
  if (s.meta === "offline" || s.meta === "error") out.push(`<div class="banner"><div class="grow">Accounts are saved on this device and will sync when the connection is back${s.pending ? ` (${s.pending} waiting)` : ""}.</div></div>`);
  return out.join("");
}

const stat = (label, value, hint = "") =>
  `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}</div>`;

export function accountCard(a, m) {
  const ddBar = m.roomPct != null ? `<div class="meter"><div class="row between"><span class="muted">Drawdown room</span><span class="num">${usd0(m.room)}</span></div><div class="bar ${m.roomPct < 0.25 ? "neg" : m.roomPct < 0.5 ? "warn" : "pos"}"><i style="width:${(m.roomPct * 100).toFixed(1)}%"></i></div></div>` : "";
  const tgt = m.phase === "eval" && m.target ? `<div class="meter"><div class="row between"><span class="muted">Profit target</span><span class="num">${usd0(Math.max(0, m.pnl))} / ${usd0(m.target)}</span></div><div class="bar"><i style="width:${Math.min(100, m.targetPct * 100).toFixed(1)}%"></i></div></div>` : "";
  const dll = m.dll ? `<div class="meter"><div class="row between"><span class="muted">Daily loss left today</span><span class="num">${usd0(m.dllRoom)}</span></div><div class="bar ${m.dllRoom / m.dll < 0.3 ? "neg" : "pos"}"><i style="width:${Math.max(0, (m.dllRoom / m.dll) * 100).toFixed(1)}%"></i></div></div>` : "";
  return `<a class="acc-card" href="#account/${a.id}">
    <div class="row between"><span class="name ellipsis">${esc(accountName(a))}</span><span class="pill s-${a.status}">${STATUS[a.status].short}</span></div>
    <div class="small muted ellipsis">${esc(a.label)}${a.platform ? " · " + esc(a.platform) : ""}</div>
    <div class="row between" style="align-items:baseline"><div class="bal">${a.size ? usd0(m.balance) : usd(m.pnl)}</div><div class="num small ${cls(m.pnl)}">${a.size ? usd(m.pnl, { cents: false }) : ""}</div></div>
    ${ddBar || tgt || dll ? `<div class="meters">${ddBar}${tgt}${dll}</div>` : !a.size && a.firm !== "personal" ? `<div class="small faint" style="margin-top:8px">Add the plan and size to track its rules.</div>` : ""}
    ${m.hints.map((h) => `<div class="hint-line ${h.kind}">${esc(h.text)}</div>`).join("")}
  </a>`;
}

let tradesMode = "list";
let calMonth = null;
export function renderTrades(root) {
  const list = applyFilters(app.enriched, app.filters).sort((a, b) => (b.date + (b.entryTime || "")).localeCompare(a.date + (a.entryTime || "")));
  const net = list.reduce((s, t) => s + t.netPnl, 0);
  const wins = list.filter((t) => t.outcome === "W").length;
  root.innerHTML = `
    <div class="topbar"><div><h1>Trades</h1><div class="sub">${list.length} trades · <span class="${cls(net)}">${usd(net)}</span> · ${pct(list.length ? (wins / list.length) * 100 : null)} wins</div></div>
      <div class="seg inline" data-mode style="width:auto"><button data-m="list" aria-pressed="${tradesMode === "list"}">List</button><button data-m="cal" aria-pressed="${tradesMode === "cal"}">Calendar</button></div></div>
    ${filterBar()}
    <div data-body></div>`;
  const bodyEl = root.querySelector("[data-body]");
  if (tradesMode === "cal") bodyEl.innerHTML = calendar(list);
  else bodyEl.innerHTML = list.length ? groupedList(list) : `<div class="empty"><h3>No trades match</h3><p>Change the filter or log a trade.</p></div>`;
  root.querySelector("[data-mode]").addEventListener("click", (e) => {
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (m) {
      tradesMode = m;
      renderTrades(root);
    }
  });
  root.onclick = (e) => {
    const nav = e.target.closest("[data-cal]");
    if (nav) {
      const [y, mo] = calMonth.split("-").map(Number);
      const d = new Date(y, mo - 1 + Number(nav.dataset.cal), 1);
      calMonth = isoDate(d).slice(0, 7);
      renderTrades(root);
    }
    const day = e.target.closest("[data-day]");
    if (day) {
      const dayTrades = list.filter((t) => t.date === day.dataset.day);
      if (dayTrades.length) {
        openSheet({ title: niceDate(day.dataset.day), cancelLabel: "Close", body: `<div class="list" style="margin-top:12px">${dayTrades.map(tradeRow).join("")}</div>` });
      } else openTradeSheet(null, { date: day.dataset.day });
    }
  };
}

function groupedList(list) {
  const days = new Map();
  for (const t of list.slice(0, 600)) (days.get(t.date) || days.set(t.date, []).get(t.date)).push(t);
  let html = "";
  for (const [d, ts] of days) {
    const sum = ts.reduce((s, t) => s + t.netPnl, 0);
    html += `<div class="day-head"><span>${esc(niceDate(d))}</span><span class="num ${cls(sum)}">${usd(sum)}</span></div><div class="list">${ts.map(tradeRow).join("")}</div>`;
  }
  if (list.length > 600) html += `<p class="caption">Showing the newest 600. Narrow the filter to see older trades.</p>`;
  return html;
}

function calendar(list) {
  const latest = list[0]?.date?.slice(0, 7) || isoDate().slice(0, 7);
  calMonth ||= latest;
  const [y, m] = calMonth.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysIn = new Date(y, m, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const totals = new Map(dailySeries(list.filter((t) => t.date.startsWith(calMonth))));
  const counts = {};
  for (const t of list) if (t.date.startsWith(calMonth)) counts[t.date] = (counts[t.date] || 0) + 1;
  const monthNet = [...totals.values()].reduce((s, v) => s + v, 0);
  const max = Math.max(1, ...[...totals.values()].map(Math.abs));
  const today = isoDate();
  let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="dow">${d}</div>`).join("");
  for (let i = 0; i < offset; i++) cells += `<div class="day empty"></div>`;
  for (let d = 1; d <= daysIn; d++) {
    const iso = `${calMonth}-${String(d).padStart(2, "0")}`;
    const v = totals.get(iso);
    const a = v != null ? 0.12 + 0.5 * (Math.abs(v) / max) : 0;
    const bg = v == null ? "" : `background:color-mix(in srgb, var(--${v >= 0 ? "pos" : "neg"}) ${Math.round(a * 100)}%, var(--bg2))`;
    cells += `<button class="day ${iso === today ? "today" : ""}" data-day="${iso}" style="${bg}" aria-label="${esc(niceDate(iso))}${v != null ? ", " + usd(v) : ""}"><b>${d}</b>${v != null ? `<span class="v">${compact(v)}</span><span class="faint" style="font-size:10px">${counts[iso]}t</span>` : ""}</button>`;
  }
  return `<div class="row between" style="margin:8px 2px 10px"><button class="icon-btn" data-cal="-1" aria-label="Previous month">${icon("back")}</button>
    <div style="text-align:center"><div style="font-weight:600">${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div><div class="small num ${cls(monthNet)}">${usd(monthNet)}</div></div>
    <button class="icon-btn" data-cal="1" aria-label="Next month">${icon("chev")}</button></div>
    <div class="cal">${cells}</div><p class="caption">Tap a day to see its trades, or an empty day to log one.</p>`;
}
