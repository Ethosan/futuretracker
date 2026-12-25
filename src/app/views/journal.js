// Trades screen, trade rows, the trade view and the one-row filter bar.
import { app, setFilters } from "../store.js";
import { tradingToday } from "../market.js";
import { applyFilters, activeFilterCount, isGamble, RANGES, dailySeries, adherenceOf, groupCopies } from "../analytics.js";
import { accountName } from "../model.js";
import { isoDate, duration, splitList } from "../../format.js";
import { minutesBetween, rMultipleOf } from "../../trade.js";
import { esc, usd, money, cls, icon, niceDate, compact, openSheet } from "../ui.js";
import { openTradeSheet } from "../sheets/trade.js";
import { openFilterSheet } from "../sheets/filters.js";
import { openQuickTag } from "../sheets/quicktag.js";
import { openDaySheet, dayNote, hasNote } from "../sheets/day.js";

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
  return `<button class="item trade" data-trade="${esc(t.id)}">
    <span class="dir ${t.dir === "Short" ? "short" : t.dir === "Long" ? "long" : ""}" aria-label="${esc(t.dir || "")}">${t.dir === "Short" ? "▼" : t.dir === "Long" ? "▲" : "·"}</span>
    <span class="grow ellipsis"><b>${esc(t.instrument || "—")}</b>${isGamble(t) ? `<i class="gdot" title="Gamble"></i>` : ""} <span class="faint">${esc(when(t))}</span></span>
    <span class="num ${cls(t.netPnl)}" style="font-weight:650">${money(t.netPnl, { sign: true })}</span>
  </button>`;
}

// Each fill of a trade, when it was scaled in or out.
function legsHtml(t) {
  const en = t.legs?.entry || [];
  const ex = t.legs?.exit || [];
  if (en.length + ex.length < 3) return "";
  const row = (side, l) => `<div class="item"><div class="grow">${side}</div><div class="end num">${esc(l.contracts)} @ ${esc(l.price)}</div></div>`;
  return `<div class="group-label">Fills</div><div class="list">${en.map((l) => row(t.dir === "Short" ? "Sell" : "Buy", l)).join("")}${ex.map((l) => row(t.dir === "Short" ? "Buy" : "Sell", l)).join("")}</div>`;
}

export function openTradeDetail(id) {
  const t = app.enriched.find((x) => x.id === String(id));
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
    ["Date", niceDate(t.date)],
    ["Time", [t.entryTime, t.exitTime].filter(Boolean).join(" → ")],
    ["Session", t.session],
    ["Contracts", t.contracts],
    ["Entry → exit", t.entry && t.exit ? `${t.entry} → ${t.exit}` : ""],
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
  const body = `
    <div class="td-head">
      <div class="v num ${cls(t.netPnl)}">${usd(t.netPnl)}</div>
      <div class="td-sub"><span class="dir ${t.dir === "Short" ? "short" : "long"}">${t.dir === "Short" ? "▼" : "▲"}</span> ${esc(t.instrument || "")}${r != null && isFinite(r) ? ` · <b>${(r >= 0 ? "+" : "") + r.toFixed(2)}R</b>` : ""}${hold != null ? ` · ${esc(duration(hold))}` : ""}</div>
    </div>
    ${tags.length ? `<div class="chips wrap tags">${tags.map((x) => `<span class="chip static">${esc(x)}</span>`).join("")}</div>` : ""}
    ${t.chart && /^https:\/\//.test(t.chart) ? `<a href="${esc(t.chart)}" target="_blank" rel="noopener noreferrer"><img src="${esc(t.chart)}" alt="Chart for this trade" class="td-chart" loading="lazy"></a>` : ""}
    <details class="fold"><summary><span>More</span></summary>
      <div class="card"><dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl></div>
      ${legsHtml(t)}
      ${text.map(([k, v]) => `<div class="group-label">${esc(k)}</div><div class="card" style="white-space:pre-wrap">${esc(v)}</div>`).join("")}
    </details>
  `;
  return openSheet({ title: niceDate(t.date), body, cancelLabel: "Close", doneLabel: "Edit", onDone: () => setTimeout(() => openTradeSheet(t), 50) });
}

export function banners(s) {
  const out = [];
  if (app.loadError === "signin") out.push(`<div class="banner warn"><div class="grow">Google sign-in expired. Showing the saved copy.</div><button class="btn small" data-signin>Sign in</button></div>`);
  else if (app.loadError) out.push(`<div class="banner warn">Couldn't load trades: ${esc(app.loadError)}</div>`);
  if (s.meta === "old-script") out.push(`<div class="banner warn"><div class="grow">Update your Apps Script to sync accounts.</div><a class="btn small" href="#settings">How</a></div>`);
  if (s.meta === "offline" || s.meta === "error") out.push(`<div class="sync-line"><span class="grow">Couldn't reach your sheet. Your changes are saved on this phone and will sync when you're back online.</span><button class="btn small" data-retry>Retry</button></div>`);
  return out.join("");
}

let tradesMode = "list";
let calMonth = null;
let calYear = null;
export function renderTrades(root) {
  const list = applyFilters(app.enriched, app.filters).sort((a, b) => (b.date + when(b)).localeCompare(a.date + when(a)));
  const untagged = list.filter((t) => !t.strat).length;
  const modes = `<div class="seg icons" data-mode>${[["list", "List"], ["cal", "Month"], ["year", "Year"]].map(([m, l]) => `<button data-m="${m}" aria-pressed="${tradesMode === m}" aria-label="${l}">${icon(m === "cal" ? "month" : m)}</button>`).join("")}</div>`;
  root.innerHTML = `
    <div class="topbar"><div><h1>Trades</h1></div>${untagged ? `<button class="chip tag-chip" data-quicktag>${untagged} to tag</button>` : ""}</div>
    ${filterBar(modes)}
    <div data-body></div>`;
  const bodyEl = root.querySelector("[data-body]");
  if (tradesMode === "cal") bodyEl.innerHTML = calendar(list);
  else if (tradesMode === "year") bodyEl.innerHTML = yearView(list);
  else bodyEl.innerHTML = list.length ? groupedList(list) : app.enriched.length ? `<div class="f-empty">No trades match these filters</div>` : `<div class="panel empty"><h3>No trades yet</h3><p class="muted">Tap + to log one, or connect the extension in More.</p></div>`;
  root.onchange = (e) => {
    if (e.target.matches("[data-group-copies]")) {
      if (!app.demo) try {
        localStorage.setItem("tj2_group_copies", e.target.checked ? "on" : "off");
      } catch {}
      renderTrades(root);
    }
  };
  root.onclick = (e) => {
    if (e.target.closest("[data-copy-toggle]")) return;
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (m) {
      tradesMode = m;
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
  </button><div class="collapse"><div class="collapse-in"><div class="cp-list">${g.trades.map((x) => `<button class="item trade" data-trade="${esc(x.id)}"><span class="grow ellipsis">${esc(x._acc ? accountName(x._acc) : x.account || "Live")}</span><span class="num ${cls(x.netPnl)}" style="font-weight:600">${money(x.netPnl, { sign: true })}</span></button>`).join("")}</div></div></div></div>`;
}
export const rowsFor = (list) => (groupingOn() ? groupCopies(list).map((x) => (x.kind === "group" ? copyRow(x) : tradeRow(x.t))) : list.map(tradeRow)).join("");

function groupedList(list) {
  const days = new Map();
  for (const t of list.slice(0, 600)) (days.get(t.date) || days.set(t.date, []).get(t.date)).push(t);
  let html = `<label class="toggle-row copy-switch"><span class="grow">Group copied trades</span><input type="checkbox" class="toggle" data-group-copies ${groupingOn() ? "checked" : ""}></label>`;
  for (const [d, ts] of days) {
    const sum = ts.reduce((s, t) => s + t.netPnl, 0);
    html += `<div class="day-head"><span>${esc(niceDate(d))}</span><span class="num ${cls(sum)}">${money(sum, { sign: true })}</span></div><div class="list">${rowsFor(ts)}</div>`;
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
    months += `<button class="card ym" data-month="${key}"><div class="row between"><b>${first.toLocaleDateString(undefined, { month: "short" })}</b><span class="num small ${n ? cls(net) : "faint"}">${n ? compact(net) : "—"}</span></div><div class="dots">${dots}</div></button>`;
  }
  return `<div class="row between" style="margin:8px 2px 10px"><button class="icon-btn" data-yr="-1" aria-label="Previous year">${icon("back")}</button>
    <div style="text-align:center"><div style="font-weight:600">${calYear}</div><div class="small num ${cls(yearNet)}">${money(yearNet, { sign: true })}</div></div>
    <button class="icon-btn" data-yr="1" aria-label="Next year">${icon("chev")}</button></div>
    <div class="year">${months}</div>`;
}
