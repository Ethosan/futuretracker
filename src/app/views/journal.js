// Today and Trades screens.
import { app, setFilters, accountByLabel, syncStatus } from "../store.js";
import { applyFilters, activeFilterCount, isGamble, RANGES, dailySeries, adherenceOf } from "../analytics.js";
import { accountMetrics, accountName, ACTIVE, STATUS, cashSummary } from "../model.js";
import { isoDate, duration } from "../../format.js";
import { minutesBetween, rMultipleOf } from "../../trade.js";
import { esc, usd, usd0, cls, icon, niceDate, compact, pct, openSheet } from "../ui.js";
import { openTradeSheet } from "../sheets/trade.js";
import { openFilterSheet } from "../sheets/filters.js";
import { openQuickTag } from "../sheets/quicktag.js";

export function filterBar() {
  const f = app.filters;
  const n = activeFilterCount(f);
  const rangeId = typeof f.range === "object" ? "custom" : f.range;
  return `<div class="filterbar">
    <div class="row">
      <button class="picker" data-open-filter aria-label="More filters">${icon("filter", 'style="width:16px;height:16px"')} Filter${n ? `<span class="pill" style="margin-left:2px">${n}</span>` : ""}</button>
      <div class="seg grow" aria-label="Gamble trades">${[["include", "All"], ["exclude", "Planned"], ["only", "Gambles"]]
        .map(([v, l]) => `<button data-gamble-v="${v}" aria-pressed="${(f.gamble || "include") === v}">${l}</button>`)
        .join("")}</div>
    </div>
    <div class="seg" aria-label="Dates">${RANGES.map((r) => `<button data-range="${r.id}" aria-pressed="${rangeId === r.id}">${r.label}</button>`).join("")}</div>
  </div>`;
}

export function bindFilterBar(root) {
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-filter]")) openFilterSheet();
    const r = e.target.closest("[data-range]");
    if (r) setFilters({ range: r.dataset.range });
    const g = e.target.closest("[data-gamble-v]");
    if (g) setFilters({ gamble: g.dataset.gambleV });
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

// Each fill of a trade, when it was scaled in or out.
function legsHtml(t) {
  const en = t.legs?.entry || [];
  const ex = t.legs?.exit || [];
  if (en.length + ex.length < 3) return "";
  const row = (side, l) => `<div class="item"><div class="grow"><div class="title">${side}</div><div class="meta">${esc(l.time || "")}</div></div><div class="end num">${esc(l.contracts)} @ ${esc(l.price)}</div></div>`;
  return `<div class="group-label">Executions</div><div class="list">${en.map((l) => row(t.dir === "Short" ? "Sell" : "Buy", l)).join("")}${ex.map((l) => row(t.dir === "Short" ? "Buy" : "Sell", l)).join("")}</div>`;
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
    ["Planned R:R", t.rr || ""],
    ["Actual R", r != null && isFinite(r) ? (r >= 0 ? "+" : "") + r.toFixed(2) + "R" : ""],
    ["Gross / fees", t.commission && Number(t.commission) ? `${usd(Number(String(t.grossPnl).replace(/[$,]/g, "")) || t.netPnl)} / ${usd(-Math.abs(Number(t.commission)))}` : ""],
    ["Plan", { followed: "Followed", broke: "Broke it" }[adherenceOf(t)] || ""],
    ["Grade", t.grade],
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
    ${legsHtml(t)}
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
  const active = app.accounts.filter((a) => ACTIVE.has(a.status));
  const metrics = active.map((a) => ({ a, m: accountMetrics(a, app.trades, app.txns, today) }));
  const attention = metrics.filter((x) => x.m.hints.length);
  const cash = cashSummary(app.txns);
  const last = [...all].sort((x, y) => (y.date + (y.entryTime || "")).localeCompare(x.date + (x.entryTime || ""))).slice(0, 6);
  const counts = {};
  for (const a of app.accounts) counts[a.status] = (counts[a.status] || 0) + 1;
  const s = syncStatus();
  // Small jobs the app can't finish on its own, each a tap away.
  const chores = [];
  const toCheck = app.accounts.filter((a) => a.autoCreated && !a.checked && ACTIVE.has(a.status));
  if (toCheck.length)
    chores.push(`<a class="item" href="#account/${toCheck[0].id}"><div class="grow"><div class="title">${toCheck.length === 1 ? "1 account was set up for you" : toCheck.length + " accounts were set up for you"}</div><div class="meta">Read from the names TradeSystem shows. Check the plan and the dates.</div></div>${icon("chev", 'class="chev"')}</a>`);
  const untaggedWeek = week.filter((t) => !t.strat).length;
  if (untaggedWeek)
    chores.push(`<a class="item" href="#insights/setups"><div class="grow"><div class="title">${untaggedWeek} trade${untaggedWeek === 1 ? "" : "s"} this week without a setup</div><div class="meta">Tag them in a few taps</div></div>${icon("chev", 'class="chev"')}</a>`);
  const lastWeek = (() => {
    const d = new Date(weekStart + "T12:00");
    d.setDate(d.getDate() - 7);
    return isoDate(d);
  })();
  if (all.some((t) => t.date >= lastWeek && t.date < weekStart) && !app.reviews.some((r) => r.week === lastWeek && r.reviewed))
    chores.push(`<a class="item" href="#insights/weekly"><div class="grow"><div class="title">Last week is ready to review</div><div class="meta">Its numbers are added up. Note what worked.</div></div>${icon("chev", 'class="chev"')}</a>`);
  const hello = new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening";

  root.innerHTML = `
    <div class="topbar"><div><span class="eyebrow">${esc(niceDate(today, { weekday: "long", day: "numeric", month: "long" }))}</span><h1 style="margin-top:10px">${esc(hello)}</h1></div></div>
    ${banners(s)}
    <div class="grid two">
      <div class="card hero feature"><div class="label">Today</div><div class="value ${cls(sum(todays))}">${usd(sum(todays))}</div><div class="small muted">${todays.length} trade${todays.length === 1 ? "" : "s"}</div></div>
      <div class="card hero"><div class="label">This week</div><div class="value ${cls(sum(week))}">${usd(sum(week), { cents: false })}</div><div class="small muted">Month ${usd(sum(month), { cents: false })}</div></div>
    </div>
    <div class="grid four" style="margin-top:12px">
      ${stat("In evaluation", (counts.pending || 0) + (counts.eval || 0), counts.pending ? `${counts.pending} not activated` : "")}
      ${stat("Funded", counts.funded || 0, counts.passed ? `${counts.passed} passed, waiting` : "")}
      ${stat("Paid out", usd0(cash.received), cash.pending ? `${usd0(cash.pending)} requested` : "")}
      ${stat("Net after fees", `<span class="${cls(cash.net)}">${usd0(cash.net, true)}</span>`, `${usd0(cash.spent)} spent`)}
    </div>
    ${attention.length || chores.length ? `<h2 class="section">Needs a look</h2><div class="list">${attention
      .map(({ a, m }) => `<a class="item" href="#account/${a.id}"><div class="grow"><div class="title">${esc(accountName(a))}</div><div class="meta">${esc(m.hints.map((h) => h.text).join(" "))}</div></div>${icon("chev", 'class="chev"')}</a>`)
      .join("")}${chores.join("")}</div>` : ""}
    <h2 class="section">Your accounts <a href="#accounts">Manage</a></h2>
    ${metrics.length ? accountsDash(metrics) : `<div class="card empty"><h3>No prop accounts yet</h3><p>Add your Tradeify, Pace or Lucid accounts to track their rules, payouts and costs.</p><a class="btn primary" href="#accounts/new">Add an account</a></div>`}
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

// Every account in one list, like a broker dashboard: a table on wide screens, two-line rows on phones.
export function accountsDash(rows) {
  const ORDER = { funded: 0, live: 1, eval: 2, passed: 3, pending: 4, breached: 5, closed: 6 };
  rows = [...rows].sort((x, y) => (ORDER[x.a.status] ?? 9) - (ORDER[y.a.status] ?? 9));
  const sized = rows.filter(({ a }) => a.size);
  const totBal = sized.reduce((s, { m }) => s + m.balance, 0);
  const totToday = rows.reduce((s, { m }) => s + m.todayPnl, 0);
  const totPnl = rows.reduce((s, { m }) => s + m.pnl, 0);
  const atRisk = rows.filter(({ m }) => m.roomPct != null && m.roomPct < 0.25).length;
  const dd = (m) => (m.room != null ? usd0(m.room) : "—");
  const dl = (m) => (m.dllRoom != null ? usd0(m.dllRoom) : "—");
  const goal = (a, m) =>
    m.phase === "eval" && m.target ? `${Math.round(Math.min(1, Math.max(0, m.targetPct)) * 100)}%` : m.phase === "funded" && m.minDays ? `${m.winDays ?? 0}/${m.minDays} days` : "—";
  return `<div class="list dash">
    <div class="dash-total"><span>${rows.length} accounts</span><span>Balance <b>${usd0(totBal)}</b></span><span>Today <b class="${cls(totToday)}">${usd(totToday, { cents: false })}</b></span><span>P&amp;L <b class="${cls(totPnl)}">${usd(totPnl, { cents: false })}</b></span>${atRisk ? `<span class="neg">${atRisk} near the floor</span>` : ""}</div>
    <div class="dash-head"><span>Account</span><span>Status</span><span>Balance</span><span>P&amp;L</span><span>Today</span><span>Drawdown left</span><span>Daily loss left</span><span>Target or payout</span></div>
    ${rows
      .map(
        ({ a, m }) => `<a class="dash-row" href="#account/${a.id}">
      <span class="who"><b>${esc(accountName(a))}</b><span>${esc(a.label)} · <span class="pill s-${a.status}">${STATUS[a.status].short}</span></span></span>
      <span class="money"><b>${a.size ? usd0(m.balance) : `<span class="${cls(m.pnl)}">${usd(m.pnl, { cents: false })}</span>`}</b><span class="${cls(m.todayPnl)}">${m.todayPnl ? usd(m.todayPnl, { cents: false }) + " today" : "Flat today"}</span></span>
      ${a.size || m.dll ? `<span class="facts">${m.room != null ? `<span>Drawdown left <b class="${m.roomPct < 0.25 ? "neg" : ""}">${dd(m)}</b></span>` : ""}${m.dll ? `<span>Daily loss left <b>${dl(m)}</b></span>` : ""}${goal(a, m) !== "—" ? `<span>${m.phase === "eval" ? "Target" : "Payout"} <b>${goal(a, m)}</b></span>` : ""}</span>` : ""}
      <span class="cell st"><span class="pill s-${a.status}">${STATUS[a.status].short}</span></span>
      <span class="cell">${a.size ? usd0(m.balance) : "—"}</span>
      <span class="cell ${cls(m.pnl)}">${usd(m.pnl, { cents: false })}</span>
      <span class="cell ${cls(m.todayPnl)}">${usd(m.todayPnl, { cents: false })}</span>
      <span class="cell ${m.roomPct != null && m.roomPct < 0.25 ? "neg" : ""}">${dd(m)}${m.floor != null ? `<small>floor ${usd0(m.floor)}</small>` : ""}</span>
      <span class="cell">${dl(m)}</span>
      <span class="cell">${goal(a, m)}</span>
    </a>`,
      )
      .join("")}
  </div>`;
}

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
let calYear = null;
export function renderTrades(root) {
  const list = applyFilters(app.enriched, app.filters).sort((a, b) => (b.date + (b.entryTime || b.exitTime || "")).localeCompare(a.date + (a.entryTime || a.exitTime || "")));
  const net = list.reduce((s, t) => s + t.netPnl, 0);
  const wins = list.filter((t) => t.outcome === "W").length;
  const untagged = list.filter((t) => !t.strat).length;
  root.innerHTML = `
    <div class="topbar"><div><h1>Trades</h1><div class="sub">${list.length} trades · <span class="${cls(net)}">${usd(net)}</span> · ${pct(list.length ? (wins / list.length) * 100 : null)} wins</div></div></div>
    <div class="seg" data-mode style="margin-bottom:10px">${[["list", "List"], ["cal", "Month"], ["year", "Year"]].map(([m, l]) => `<button data-m="${m}" aria-pressed="${tradesMode === m}">${l}</button>`).join("")}</div>
    ${filterBar()}
    ${untagged && tradesMode === "list" ? `<div class="card nudge" style="margin:4px 0 10px"><div class="grow"><b>${untagged} without a setup</b><div class="small muted">A few taps each.</div></div><button class="btn small" data-quicktag>Tag them</button></div>` : ""}
    <div data-body></div>`;
  const bodyEl = root.querySelector("[data-body]");
  if (tradesMode === "cal") bodyEl.innerHTML = calendar(list);
  else if (tradesMode === "year") bodyEl.innerHTML = yearView(list);
  else bodyEl.innerHTML = list.length ? groupedList(list) : `<div class="empty"><h3>No trades match</h3><p>Change the filter or log a trade.</p></div>`;
  root.onclick = (e) => {
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (m) {
      tradesMode = m;
      return renderTrades(root);
    }
    if (e.target.closest("[data-quicktag]")) return openQuickTag(list);
    const nav = e.target.closest("[data-cal]");
    if (nav) {
      const [y, mo] = calMonth.split("-").map(Number);
      const d = new Date(y, mo - 1 + Number(nav.dataset.cal), 1);
      calMonth = isoDate(d).slice(0, 7);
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
      const to = isoDate(end);
      const ts = list.filter((t) => t.date >= from && t.date <= to);
      return openSheet({ title: "Week of " + niceDate(from), cancelLabel: "Close", body: `<div class="list" style="margin-top:12px">${ts.map(tradeRow).join("")}</div>` });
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
    cells += `<button class="day ${iso === today ? "today" : ""}" data-day="${iso}" style="${bg}" aria-label="${esc(niceDate(iso))}${v != null ? ", " + usd(v) : ""}"><b>${d}</b>${v != null ? `<span class="v">${compact(v)}</span><span class="n">${counts[iso]} trade${counts[iso] === 1 ? "" : "s"}</span>` : ""}</button>`;
  }
  return `<div class="row between" style="margin:8px 2px 10px"><button class="icon-btn" data-cal="-1" aria-label="Previous month">${icon("back")}</button>
    <div style="text-align:center"><div style="font-weight:600">${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div><div class="small num ${cls(monthNet)}">${usd(monthNet)}</div></div>
    <button class="icon-btn" data-cal="1" aria-label="Next month">${icon("chev")}</button></div>
    <div class="cal">${cells}</div>
    ${weekTotals(list)}
    <p class="caption">Tap a day to see its trades, or an empty day to log one.</p>`;
}

// Weeks that touch the shown month, Monday to Sunday, with their totals.
function weekTotals(list) {
  const [y, m] = calMonth.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const last = new Date(y, m, 0);
  const rows = [];
  for (const d = new Date(first); d <= last; d.setDate(d.getDate() + 7)) {
    const from = isoDate(d);
    const e = new Date(d);
    e.setDate(e.getDate() + 6);
    const to = isoDate(e);
    const ts = list.filter((t) => t.date >= from && t.date <= to);
    const net = ts.reduce((s, t) => s + t.netPnl, 0);
    const days = new Set(ts.map((t) => t.date)).size;
    rows.push(`<button class="item" data-weekof="${from}" ${ts.length ? "" : "disabled"}><div class="grow"><div class="title">${esc(niceDate(from))} to ${esc(niceDate(to))}</div><div class="meta">${ts.length ? `${ts.length} trades · ${days} days` : "No trades"}</div></div><div class="end num ${cls(net)}" style="font-weight:600">${ts.length ? usd(net, { cents: false }) : ""}</div></button>`);
  }
  return `<div class="group-label" style="margin-top:16px">Weeks</div><div class="list">${rows.join("")}</div>`;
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
    months += `<button class="card ym" data-month="${key}"><div class="row between"><b>${first.toLocaleDateString(undefined, { month: "short" })}</b><span class="num small ${n ? cls(net) : "faint"}">${n ? compact(net) : "—"}</span></div><div class="dots">${dots}</div></button>`;
  }
  return `<div class="row between" style="margin:8px 2px 10px"><button class="icon-btn" data-yr="-1" aria-label="Previous year">${icon("back")}</button>
    <div style="text-align:center"><div style="font-weight:600">${calYear}</div><div class="small num ${cls(yearNet)}">${usd(yearNet)} · ${totals.size} days</div></div>
    <button class="icon-btn" data-yr="1" aria-label="Next year">${icon("chev")}</button></div>
    <div class="year">${months}</div><p class="caption">Tap a month to open it.</p>`;
}
