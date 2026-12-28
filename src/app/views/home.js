import { captureBanner, dailyBrief } from "./briefing.js";
import { countsAsTrade } from "../../trade.js";
// Home: a calm trading desk. NY clock, one period over a curve you can scrub, accounts sorted into
// At risk, Payout ready and On track, and today (trades and the day note) folded away.
import { app, syncStatus } from "../store.js";
import { dailySeries } from "../analytics.js";
import { ACTIVE } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, money, cls, icon, niceDate, toast } from "../ui.js";
import { banners, rowsFor } from "./journal.js";
import { futuresStatus, nySession, tradingToday } from "../market.js";
import { metricsFor, accountState, stateRow } from "./parts.js";
import { installMode, install, installHidden, hideInstall, onInstallChange } from "../install.js";
import { openDaySheet, dayNote, hasNote } from "../sheets/day.js";
import { openCheckin } from "../sheets/checkin.js";
import { openHabitReview, pendingHabits } from "../sheets/habits.js";
import { openRecap, recapFor, recapSeen } from "../sheets/recap.js";
import { frostCard, printNumber } from "../looks.js";
import { smartConfig, worstHours, hourRange } from "../smart.js";

const sum = (list) => list.reduce((s, t) => s + (t.netPnl || 0), 0);
// "+$1.2K" for a day chip, so five fit across a phone.
const short = (v) => (Math.abs(v) >= 1000 ? (v < 0 ? "−" : "+") + "$" + (Math.abs(v) / 1000).toFixed(Math.abs(v) >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "K" : money(v, { sign: true }));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const PERIODS = ["day", "week", "month"];
export const GROUPS = [
  { id: "care", label: "Review" },
  { id: "payout", label: "Payout ready" },
  { id: "ok", label: "On track" },
];

// "1h 48m 12s", or "3d 7h" when it's days away.
function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s >= 48 * 3600) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s` : `${m}m ${String(sec).padStart(2, "0")}s`;
}
function clock() {
  const f = futuresStatus();
  const s = nySession();
  const why = f.state === "closed" ? ({ holiday: "Holiday, ", early: "Closed early, " }[f.reason] || "Weekend, ") : s.early ? "Half day, " : "";
  return `<span class="ck-l">${why}NY ${s.open ? "closes" : "opens"} in</span><b class="num">${countdown(s.ms)}</b>`;
}

// Long totals step down a size so the hero number stays on one line.
const fit = (el) => (el.dataset.len = el.textContent.length >= 11 ? "l" : el.textContent.length >= 9 ? "m" : "");

// Counts a number from its old value to the new one.
function countTo(el, from, to, fmt) {
  if (still() || from === to) return (el.textContent = fmt(to)), fit(el);
  el.textContent = fmt(to);
  fit(el);
  if (printNumber(el, fmt(to))) return;
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 550);
    el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    fit(el);
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// A cumulative curve as SVG paths in a 300 by 64 box.
function curvePaths(pts) {
  if (pts.length < 2) return { line: "", area: "", dd: "" };
  const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts);
  const span = hi - lo || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * 300, 58 - ((v - lo) / span) * 52]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  // Running high, so the stretch under a previous high can be shaded as drawdown.
  let peak = -Infinity;
  const highs = pts.map((v, i) => [xy[i][0], 58 - ((Math.max((peak = Math.max(peak, v)), v) - lo) / span) * 52]);
  const under = pts.some((v, i) => xy[i][1] - highs[i][1] > 0.5);
  const dd = under ? `${highs.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")} ${[...xy].reverse().map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")} Z` : "";
  return { line, area: `${line} L300 64 L0 64 Z`, dd, xy };
}

let ticking = null;
let installWatch = false;
let period = "month";
let group = null;
let todayOpen = false;

export function renderHome(root) {
  root.dataset.screen = "home";
  const today = tradingToday();
  const all = app.enriched;
  const monthStart = today.slice(0, 8) + "01";
  // The trading week starts on Monday of the trading day, not this phone's calendar day.
  const weekStart = (() => {
    const d = new Date(today + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  })();
  const byTime = (x, y) => (x.date + (x.entryTime || x.exitTime || "")).localeCompare(y.date + (y.entryTime || y.exitTime || ""));
  const todays = all.filter((t) => t.date === today).sort(byTime);
  const metrics = metricsFor(app.accounts.filter((a) => ACTIVE.has(a.status))).map((x) => ({ ...x, s: accountState(x.a, x.m) }));
  const hour = new Date().getHours();
  const hello = hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // Small jobs, each a tap: accounts set up for you, untagged trades, last week's review.
  const week = all.filter((t) => t.date >= weekStart);
  const chores = [];
  const toCheck = app.accounts.filter((a) => a.autoCreated && !a.checked && ACTIVE.has(a.status));
  if (toCheck.length) chores.push({ text: toCheck.length === 1 ? "1 new account to check" : `${toCheck.length} new accounts to check`, href: `#account/${esc(toCheck[0].id)}` });
  const smart = smartConfig(app.settings);
  const toReview = smart.habits && smart.reviewHabits ? pendingHabits().length : 0;
  if (toReview) chores.unshift({ text: toReview === 1 ? "1 habit tag to review" : `${toReview} habit tags to review`, action: "habits" });
  const untagged = week.filter((t) => countsAsTrade(t) && !t.strat).length;
  if (untagged) chores.push({ text: `${untagged} to tag`, href: "#insights/setups" });
  const lastWeek = (() => {
    const d = new Date(weekStart + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - 7);
    return d.toISOString().slice(0, 10);
  })();
  if (all.some((t) => t.date >= lastWeek && t.date < weekStart) && !app.reviews.some((r) => r.week === lastWeek && r.reviewed)) chores.push({ text: "Review last week", href: "#insights/weekly" });

  // One period at a time, with its running total for the curve.
  function periodData(p) {
    const label = { day: "Today", week: "This week", month: new Date().toLocaleDateString(undefined, { month: "long" }) }[p];
    const list = p === "day" ? todays : p === "week" ? week : all.filter((t) => t.date >= monthStart);
    const counted = list.filter(countsAsTrade);
    const n = counted.length;
    const wins = counted.filter((t) => (t.netPnl || 0) > 0).length;
    const sub = n ? `${n} ${n === 1 ? "trade" : "trades"}, ${Math.round((wins / n) * 100)}% won` : list.length ? "P&L only" : { day: "No trades today", week: "No trades this week", month: "No trades this month" }[p];
    let labels = [], pts = [];
    if (p === "day") {
      let eq = 0;
      labels = ["", ...list.map((t) => t.entryTime || t.exitTime || "")];
      pts = [0, ...list.map((t) => +(eq += t.netPnl || 0).toFixed(2))];
    } else {
      let eq = 0;
      const days = dailySeries(list);
      labels = days.map(([d]) => d);
      pts = days.map(([, v]) => +(eq += v).toFixed(2));
    }
    return { label, total: sum(list), sub, labels, pts };
  }

  const counts = Object.fromEntries(GROUPS.map((g) => [g.id, metrics.filter((x) => x.s.group === g.id).length]));
  if (!group || !counts[group]) group = GROUPS.find((g) => counts[g.id])?.id || "ok";
  const rowsHtml = () => {
    const picked = metrics.filter((x) => x.s.group === group);
    const label = GROUPS.find((g) => g.id === group).label.toLowerCase();
    return {
      rows: picked.length ? picked.slice(0, 4).map(({ a, m, s }) => stateRow(a, m, s)).join("") : `<div class="f-empty">None right now</div>`,
      more: picked.length > 4 ? `<a class="see-more" href="#accounts">See all ${picked.length} ${esc(label)}</a>` : "",
    };
  };
  const total = metrics.length || 1;
  const note = dayNote(today);
  const noteLine = hasNote(note) ? [note.grade && `Grade ${note.grade}`, note.satOut && "Sat out", (note.review || note.plan || "").split("\n")[0]].filter(Boolean).join(" · ") : "Plan the session or note how it went";
  // At most one piece of help at a time, the most urgent first: a warning while you trade in an hour you
  // usually lose in, then last week's recap early in the week.
  const smartLine = (() => {
    if (smart.hours && futuresStatus().state === "open") {
      const bad = worstHours(all).get(new Date().getHours());
      if (bad) return { tone: "warn", text: `You've lost ${bad.lost} of your last ${bad.n} trades ${hourRange(bad.hour)}`, action: "" };
    }
    const dow = new Date(today + "T12:00:00Z").getUTCDay();
    if (smart.recap && (dow === 1 || dow === 2) && !recapSeen(weekStart)) {
      const r = recapFor(weekStart);
      if (r) return { tone: "blue", text: `Last week ${money(r.net, { sign: true })}. See the recap`, action: "recap" };
    }
    return null;
  })();
  const lastDays = dailySeries(all).slice(-5);
  const cur = periodData(period);
  const r0 = rowsHtml();
  const mode = installHidden() ? null : installMode();

  root.innerHTML = `
    <div class="f-top"><div class="grow"><h1 class="hello">${esc(hello)}</h1><div class="date">${esc(niceDate(today, { weekday: "long", day: "numeric", month: "long" }))}</div></div>
      <div class="ny-chip" data-clock>${clock()}</div></div>
    ${banners(syncStatus())}
    ${captureBanner()}
    <div class="f-hero" data-hero>
      <i class="hero-glow" aria-hidden="true"></i>
      <div class="hero-l" data-hero-l>${esc(cur.label)}</div>
      <div class="hero-v num ${cls(cur.total)}" data-hero-v>${money(cur.total, { sign: true })}</div>
      <div class="hero-s" data-hero-s>${esc(cur.sub)}</div>
      <div class="hero-c" data-scrub><svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="ftArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e8bff" stop-opacity=".22"/><stop offset="1" stop-color="#1e8bff" stop-opacity="0"/></linearGradient></defs>
        <path data-area fill="url(#ftArea)"/><path data-dd class="hc-dd"/><path data-line class="hc-line" fill="none" vector-effect="non-scaling-stroke"/></svg><i class="hc-dot" data-dot hidden></i></div>
    </div>
    <div class="f-seg" role="group" aria-label="Period" style="--n:3;--i:${PERIODS.indexOf(period)}"><i class="thumb" aria-hidden="true"></i>${PERIODS.map((p) => `<button type="button" data-period="${p}" aria-pressed="${p === period}">${{ day: "Day", week: "Week", month: "Month" }[p]}</button>`).join("")}</div>
    ${
      lastDays.length
        ? `<ul class="day-chips" aria-label="Last trading days">${lastDays
            .map(([d, v]) => `<li><button type="button" class="day-chip ${cls(v)}" data-day="${esc(d)}"><span>${esc(niceDate(d, { weekday: "short", day: "numeric" }))}</span><b class="num">${short(v)}</b></button></li>`)
            .join("")}</ul>`
        : ""
    }
    ${dailyBrief(metrics,today,app.hideMoney)}
    ${smartLine ? `<button type="button" class="smart-line ${smartLine.tone}" ${smartLine.action ? `data-smart="${smartLine.action}"` : "disabled"}><i></i><span>${esc(smartLine.text)}</span>${smartLine.action ? icon("chev", 'class="f-chev"') : ""}</button>` : ""}
    ${chores.length ? `<div class="pills">${chores.slice(0, 2).map((p) => (p.action ? `<button type="button" class="pill-line blue" data-smart="${p.action}"><i></i><span class="wraps">${esc(p.text)}</span></button>` : `<a class="pill-line blue" href="${p.href}"><i></i><span class="wraps">${esc(p.text)}</span></a>`)).join("")}</div>` : ""}
    ${
      metrics.length
        ? `<section class="panel">
      <div class="p-head"><h2>Your ${metrics.length} ${metrics.length === 1 ? "account" : "accounts"}</h2><a href="#accounts">See all</a></div>
      <div class="health" aria-hidden="true">${GROUPS.map((g) => (counts[g.id] ? `<i class="h-${g.id}" style="flex:${counts[g.id] / total}"></i>` : "")).join("")}</div>
      <div class="tiles">${GROUPS.map((g) => `<button type="button" class="tile t-${g.id}" data-group="${g.id}" aria-pressed="${g.id === group}"><b class="num">${counts[g.id]}</b><span>${g.label}</span></button>`).join("")}</div>
      <div class="f-list" data-rows>${r0.rows}</div><div data-more>${r0.more}</div>
    </section>`
        : `<section class="panel empty"><h3>No accounts yet</h3><a class="btn primary" href="#accounts/new">Add an account</a></section>`
    }
    <section class="panel today${todayOpen ? " open" : ""}" data-today-panel>
      <button type="button" class="t-head" data-today aria-expanded="${todayOpen}"><span class="h2">Today</span><span class="t-sum">${todays.length ? `${todays.length} ${todays.length === 1 ? "trade" : "trades"} <b class="num ${cls(sum(todays))}">${money(sum(todays), { sign: true })}</b>` : "No trades today"}${icon("down", 'class="t-chev"')}</span></button>
      <div class="collapse"><div class="collapse-in">
        <button type="button" class="f-row day-row" data-daynote>${icon("edit", 'class="dn-ic"')}<span class="f-main"><span class="f-title">Day note</span><span class="f-line">${esc(noteLine)}</span></span>${icon("chev", 'class="f-chev"')}</button>
        ${todays.length ? `<div class="list flat">${rowsFor([...todays].reverse())}</div>` : ""}
        <div class="t-act"><a class="btn" href="#trades">All trades</a><button type="button" class="btn primary" data-checkin>Check in</button></div>
      </div></div>
    </section>
    ${
      mode
        ? `<div class="card install"><div class="grow"><b>Add to your home screen</b><div class="small muted">${mode === "ios" ? "Tap Share, then Add to Home Screen." : "Opens full screen and works offline."}</div></div>${mode === "prompt" ? `<button class="btn small primary" data-install>Install</button>` : ""}<button class="icon-btn" data-install-hide aria-label="Hide">${icon("close")}</button></div>`
        : ""
    }
  `;

  // The curve, redrawn (and drawn in) whenever the period changes.
  const hero = root.querySelector("[data-hero]");
  const lineEl = root.querySelector("[data-line]");
  const areaEl = root.querySelector("[data-area]");
  const ddEl = root.querySelector("[data-dd]");
  const dot = root.querySelector("[data-dot]");
  let shown = cur;
  function drawCurve(d, animate) {
    const p = curvePaths(d.pts);
    lineEl.setAttribute("d", p.line);
    areaEl.setAttribute("d", p.area);
    ddEl.setAttribute("d", p.dd);
    hero.classList.toggle("flat", !p.line);
    if (animate && !still() && p.line) {
      lineEl.classList.remove("draw");
      void lineEl.getBoundingClientRect();
      lineEl.classList.add("draw");
    }
    shown = { ...d, xy: p.xy };
  }
  drawCurve(cur, !root.classList.contains("still"));
  frostCard(hero);

  // Scrub along the curve: the big number shows the running total at that point.
  const scrub = root.querySelector("[data-scrub]");
  const vEl = root.querySelector("[data-hero-v]");
  const sEl = root.querySelector("[data-hero-s]");
  fit(vEl);
  if (!root.classList.contains("still")) printNumber(vEl, vEl.textContent);
  const at = (e) => {
    if (!shown.xy) return;
    const r = scrub.getBoundingClientRect();
    const i = Math.max(0, Math.min(shown.pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (shown.pts.length - 1))));
    const v = shown.pts[i];
    vEl.textContent = money(v, { sign: true });
    vEl.className = `hero-v num ${cls(v)}`;
    fit(vEl);
    const lab = shown.labels[i];
    sEl.textContent = period === "day" ? (lab ? `Running total at ${lab}` : "Start of the day") : `Running total on ${niceDate(lab, { day: "numeric", month: "short" })}`;
    const [x, y] = shown.xy[i];
    dot.hidden = false;
    dot.style.left = (x / 300) * 100 + "%";
    dot.style.top = (y / 64) * 100 + "%";
  };
  const release = () => {
    if (dot.hidden) return;
    dot.hidden = true;
    vEl.textContent = money(shown.total, { sign: true });
    vEl.className = `hero-v num ${cls(shown.total)}`;
    fit(vEl);
    sEl.textContent = shown.sub;
  };
  scrub.addEventListener("pointerdown", (e) => (scrub.setPointerCapture?.(e.pointerId), at(e)));
  scrub.addEventListener("pointermove", (e) => (e.buttons || e.pointerType === "mouse") && at(e));
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) scrub.addEventListener(ev, release);
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    hero.style.setProperty("--hx", e.clientX - r.left + "px");
    hero.style.setProperty("--hy", e.clientY - r.top + "px");
  });

  clearInterval(ticking);
  ticking = setInterval(() => {
    const el = root.querySelector("[data-clock]");
    if (!el || !root.isConnected) return clearInterval(ticking);
    el.innerHTML = clock();
  }, still() ? 30000 : 1000);
  if (!installWatch) {
    installWatch = true;
    onInstallChange(() => location.hash.match(/^#?(today|home)?$/) && dispatchEvent(new Event("tj2:redraw")));
  }

  root.onclick = async (e) => {
    const p = e.target.closest("[data-period]")?.dataset.period;
    if (p && p !== period) {
      const from = shown.total;
      period = p;
      const d = periodData(p);
      const seg = e.target.closest(".f-seg");
      seg.style.setProperty("--i", PERIODS.indexOf(p));
      seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.period === p)));
      root.querySelector("[data-hero-l]").textContent = d.label;
      sEl.textContent = d.sub;
      vEl.className = `hero-v num ${cls(d.total)}`;
      countTo(vEl, from, d.total, (v) => money(v, { sign: true }));
      drawCurve(d, true);
      return;
    }
    const g = e.target.closest("[data-group]")?.dataset.group;
    if (g) {
      group = g;
      root.querySelectorAll("[data-group]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.group === g)));
      const r = rowsHtml();
      root.querySelector("[data-rows]").innerHTML = r.rows;
      root.querySelector("[data-more]").innerHTML = r.more;
      return;
    }
    if (e.target.closest("[data-today]")) {
      todayOpen = !todayOpen;
      root.querySelector("[data-today-panel]").classList.toggle("open", todayOpen);
      e.target.closest("[data-today]").setAttribute("aria-expanded", String(todayOpen));
      return;
    }
    const sm = e.target.closest("[data-smart]")?.dataset.smart;
    if (sm === "habits") return openHabitReview();
    if (sm === "recap") return openRecap(weekStart, () => renderHome(root));
    if (e.target.closest("[data-daynote]")) return openDaySheet(today);
    const dayChip = e.target.closest("[data-day]")?.dataset.day;
    if (dayChip) return openDaySheet(dayChip);
    if (e.target.closest("[data-checkin]")) return openCheckin(today);
    if (e.target.closest("[data-install]")) {
      if (await install()) toast("Added to your home screen");
    }
    if (e.target.closest("[data-install-hide]")) {
      hideInstall();
      e.target.closest(".install").remove();
    }
  };
}
