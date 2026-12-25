// Home: a calm trading desk. NY clock, one period over a soft curve, accounts sorted into Need care, Payout ready and On track, and today folded away.
import { app, syncStatus } from "../store.js";
import { dailySeries } from "../analytics.js";
import { ACTIVE } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, money, cls, icon, niceDate, toast } from "../ui.js";
import { tradeRow, banners } from "./journal.js";
import { lineChart } from "./charts.js";
import { futuresStatus, nySession, span } from "../market.js";
import { metricsFor, accountState, stateRow } from "./parts.js";
import { installMode, install, installHidden, hideInstall, onInstallChange } from "../install.js";

const sum = (list) => list.reduce((s, t) => s + (t.netPnl || 0), 0);

function clock() {
  const f = futuresStatus();
  const s = nySession();
  const why = f.state === "closed" ? (/holiday/.test(f.label) ? "Holiday" : "Weekend") : "";
  return `<span class="ck-l">${why ? why + ", " : ""}NY ${s.open ? "closes" : "opens"} in</span><b class="num">${span(s.ms)}</b>`;
}

let ticking = null;
let installWatch = false;
let period = "month";
let group = null;
let todayOpen = false;
const GROUPS = [
  { id: "care", label: "Need care" },
  { id: "payout", label: "Payout ready" },
  { id: "ok", label: "On track" },
];

export function renderHome(root) {
  const today = isoDate();
  const all = app.enriched;
  const monthStart = today.slice(0, 8) + "01";
  const weekStart = (() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return isoDate(d);
  })();
  const month = all.filter((t) => t.date >= monthStart);
  const week = all.filter((t) => t.date >= weekStart);
  const byTime = (x, y) => (x.date + (x.entryTime || x.exitTime || "")).localeCompare(y.date + (y.entryTime || y.exitTime || ""));
  const todays = all.filter((t) => t.date === today).sort(byTime);
  const metrics = metricsFor(app.accounts.filter((a) => ACTIVE.has(a.status))).map((x) => ({ ...x, s: accountState(x.a, x.m) }));
  const hour = new Date().getHours();
  const hello = hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  // Small jobs, each a tap: accounts set up for you, untagged trades, last week's review.
  const chores = [];
  const toCheck = app.accounts.filter((a) => a.autoCreated && !a.checked && ACTIVE.has(a.status));
  if (toCheck.length) chores.push({ tone: "blue", text: toCheck.length === 1 ? "1 new account to check" : `${toCheck.length} new accounts to check`, href: `#account/${toCheck[0].id}` });
  const untagged = week.filter((t) => !t.strat).length;
  if (untagged) chores.push({ tone: "blue", text: `${untagged} to tag`, href: "#insights/setups" });
  const lastWeek = (() => {
    const d = new Date(weekStart + "T12:00");
    d.setDate(d.getDate() - 7);
    return isoDate(d);
  })();
  if (all.some((t) => t.date >= lastWeek && t.date < weekStart) && !app.reviews.some((r) => r.week === lastWeek && r.reviewed))
    chores.push({ tone: "blue", text: "Review last week", href: "#insights/weekly" });

  // The hero: one period at a time.
  const P = {
    day: { label: "Today", list: todays },
    week: { label: "This week", list: week },
    month: { label: new Date().toLocaleDateString(undefined, { month: "long" }), list: month },
  };
  const cur = P[period];
  const n = cur.list.length;
  const wins = cur.list.filter((t) => (t.netPnl || 0) > 0).length;
  const sub = n ? `${n} ${n === 1 ? "trade" : "trades"}, ${Math.round((wins / n) * 100)}% won` : "No trades yet";

  // Accounts by status; the first group with anyone in it opens by default.
  const counts = Object.fromEntries(GROUPS.map((g) => [g.id, metrics.filter((x) => x.s.group === g.id).length]));
  if (!group || !counts[group]) group = GROUPS.find((g) => counts[g.id])?.id || "ok";
  const picked = metrics.filter((x) => x.s.group === group);
  const shown = picked.slice(0, 4);
  const gLabel = GROUPS.find((g) => g.id === group).label.toLowerCase();

  const mode = installHidden() ? null : installMode();

  root.innerHTML = `
    <div class="f-top"><div class="grow"><h1 class="hello">${esc(hello)}</h1><div class="date">${esc(niceDate(today, { weekday: "long", day: "numeric", month: "long" }))}</div></div>
      <div class="ny-chip" data-clock>${clock()}</div></div>
    ${banners(syncStatus())}
    <a class="f-hero" href="#insights">
      <div class="hero-l">${esc(cur.label)}</div>
      <div class="hero-v num ${cls(sum(cur.list))}">${money(sum(cur.list), { sign: true })}</div>
      <div class="hero-s">${esc(sub)}</div>
      <div class="hero-c"><canvas data-desk aria-hidden="true"></canvas></div>
    </a>
    <div class="f-seg" role="group" aria-label="Period">${["day", "week", "month"].map((p) => `<button type="button" data-period="${p}" aria-pressed="${p === period}">${{ day: "Day", week: "Week", month: "Month" }[p]}</button>`).join("")}</div>
    ${chores.length ? `<div class="pills">${chores.slice(0, 2).map((p) => `<a class="pill-line ${p.tone}" href="${p.href}"><i></i><span class="ellipsis">${esc(p.text)}</span></a>`).join("")}</div>` : ""}
    ${
      metrics.length
        ? `<section class="panel">
      <div class="p-head"><h2>Your ${metrics.length} ${metrics.length === 1 ? "account" : "accounts"}</h2><a href="#accounts">See all</a></div>
      <div class="tiles">${GROUPS.map((g) => `<button type="button" class="tile t-${g.id}" data-group="${g.id}" aria-pressed="${g.id === group}"><b class="num">${counts[g.id]}</b><span>${g.label}</span></button>`).join("")}</div>
      <div class="f-list">${shown.length ? shown.map(({ a, m, s }) => stateRow(a, m, s)).join("") : `<div class="f-empty">None right now</div>`}</div>
      ${picked.length > 4 ? `<a class="see-more" href="#accounts">See all ${picked.length} ${esc(gLabel)}</a>` : ""}
    </section>`
        : `<section class="panel empty"><h3>No accounts yet</h3><a class="btn primary" href="#accounts/new">Add an account</a></section>`
    }
    <section class="panel today">
      <button type="button" class="t-head" data-today aria-expanded="${todayOpen}"><span class="h2">Today</span><span class="t-sum">${todays.length ? `${todays.length} ${todays.length === 1 ? "trade" : "trades"} <b class="num ${cls(sum(todays))}">${money(sum(todays), { sign: true })}</b>` : "No trades"}${icon("down", 'class="t-chev"')}</span></button>
      ${todayOpen && todays.length ? `<div class="list flat">${[...todays].reverse().map(tradeRow).join("")}</div>` : ""}
    </section>
    ${
      mode
        ? `<div class="card install"><div class="grow"><b>Add to your home screen</b><div class="small muted">${mode === "ios" ? "Tap Share, then Add to Home Screen." : "Opens full screen and works offline."}</div></div>${mode === "prompt" ? `<button class="btn small primary" data-install>Install</button>` : ""}<button class="icon-btn" data-install-hide aria-label="Hide">${icon("close")}</button></div>`
        : ""
    }
  `;

  const canvas = root.querySelector("[data-desk]");
  if (canvas) {
    let labels, pts;
    if (period === "day") {
      let eq = 0;
      labels = todays.map((t) => t.entryTime || t.exitTime || t.date);
      pts = todays.map((t) => +(eq += t.netPnl || 0).toFixed(2));
      if (pts.length) (labels = ["", ...labels]), (pts = [0, ...pts]);
    } else {
      // Early in a month, the last 30 days, so the hero is never blank.
      let days = dailySeries(cur.list);
      if (period === "month" && days.length < 2) {
        const from = new Date();
        from.setDate(from.getDate() - 30);
        days = dailySeries(all.filter((t) => t.date >= isoDate(from)));
      }
      let eq = 0;
      labels = days.map(([d]) => d);
      pts = days.map(([, p]) => +(eq += p).toFixed(2));
    }
    if (pts.length > 1) lineChart(canvas, labels, pts, null, { bare: true });
    else canvas.closest(".hero-c").classList.add("flat");
  }

  clearInterval(ticking);
  ticking = setInterval(() => {
    const el = root.querySelector("[data-clock]");
    if (!el || !root.isConnected) return clearInterval(ticking);
    el.innerHTML = clock();
  }, 30000);
  if (!installWatch) {
    installWatch = true;
    onInstallChange(() => location.hash.match(/^#?(today|home)?$/) && dispatchEvent(new Event("tj2:redraw")));
  }

  root.onclick = async (e) => {
    const p = e.target.closest("[data-period]")?.dataset.period;
    if (p) return (period = p), renderHome(root);
    const g = e.target.closest("[data-group]")?.dataset.group;
    if (g) return (group = g), renderHome(root);
    if (e.target.closest("[data-today]")) return (todayOpen = !todayOpen), renderHome(root);
    if (e.target.closest("[data-install]")) {
      if (await install()) toast("Added to your home screen");
    }
    if (e.target.closest("[data-install-hide]")) {
      hideInstall();
      e.target.closest(".install").remove();
    }
  };
}
