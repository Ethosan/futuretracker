// Home: a calm trading desk. Market clock, this month over a soft curve, accounts as ring cards, and today folded away.
import { app, syncStatus } from "../store.js";
import { dailySeries } from "../analytics.js";
import { ACTIVE, moneyByFirm } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, money, cls, icon, niceDate, toast } from "../ui.js";
import { tradeRow, banners } from "./journal.js";
import { lineChart } from "./charts.js";
import { futuresStatus, nySession, span } from "../market.js";
import { ringCard, metricsFor, sortAccounts, attentionPills } from "./parts.js";
import { installMode, install, installHidden, hideInstall, onInstallChange } from "../install.js";

const sum = (list) => list.reduce((s, t) => s + (t.netPnl || 0), 0);
const localTime = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function clock() {
  const f = futuresStatus();
  const s = nySession();
  const when = s.open ? `New York closes in <b>${span(s.ms)}</b>` : `New York opens in <b>${span(s.ms)}</b>`;
  return `<span class="mk ${f.state}"><i></i>${esc(f.label)}</span><span class="mk-when">${when}<span class="faint"> · ${esc(localTime(s.until))}</span></span>`;
}

let ticking = null;
let installWatch = false;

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
  const todays = all.filter((t) => t.date === today).sort((x, y) => (y.entryTime || y.exitTime || "").localeCompare(x.entryTime || x.exitTime || ""));
  const metrics = sortAccounts(metricsFor(app.accounts.filter((a) => ACTIVE.has(a.status))));
  const cash = moneyByFirm(app.accounts, app.txns).total;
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

  const mode = installHidden() ? null : installMode();
  const recent = [...all].sort((x, y) => (y.date + (y.entryTime || y.exitTime || "")).localeCompare(x.date + (x.entryTime || x.exitTime || ""))).slice(0, 3);

  root.innerHTML = `
    <div class="home-top"><span class="date">${esc(niceDate(today, { weekday: "short", day: "numeric", month: "short" }))}</span><a class="icon-btn" href="#settings" aria-label="Settings">${icon("settings")}</a></div>
    <h1 class="hello">${esc(hello)}</h1>
    <div class="market" data-clock>${clock()}</div>
    ${banners(syncStatus())}
    <a class="card desk" href="#insights">
      <canvas data-desk aria-hidden="true"></canvas>
      <div class="desk-in">
        <div class="label">${esc(new Date().toLocaleDateString(undefined, { month: "long" }))}</div>
        <div class="desk-v num ${cls(sum(month))}">${money(sum(month), { sign: true })}</div>
        <div class="desk-chips"><span>Today <b class="${cls(sum(todays))}">${money(sum(todays), { sign: true })}</b></span><span>Week <b class="${cls(sum(week))}">${money(sum(week), { sign: true })}</b></span></div>
      </div>
    </a>
    ${attentionPills(metrics, chores)}
    ${
      metrics.length
        ? `<div class="h-head"><h2>Accounts</h2><a href="#accounts">All</a></div><div class="ring-strip">${metrics.map(({ a, m }) => ringCard(a, m)).join("")}</div>`
        : `<div class="card empty"><h3>No accounts yet</h3><a class="btn primary" href="#accounts/new">Add an account</a></div>`
    }
    ${
      cash.in || cash.out
        ? `<a class="card inout" href="#insights/money"><div class="row between"><span class="label">In vs out</span><b class="num ${cls(cash.net)}">${money(cash.net, { sign: true })}</b></div>
      <div class="io-bar"><i class="in" style="flex:${Math.max(cash.in, 1)}"></i><i class="out" style="flex:${Math.max(cash.out, 1)}"></i></div>
      <div class="row between small"><span class="pos">In ${money(cash.in)}</span><span class="neg">Out ${money(cash.out)}</span></div></a>`
        : ""
    }
    <details class="fold"${todays.length ? "" : ""}><summary><span>Today</span><span class="num ${cls(sum(todays))}">${todays.length ? `${money(sum(todays), { sign: true })} · ${todays.length}` : "No trades"}</span></summary>
      ${todays.length ? `<div class="list">${todays.map(tradeRow).join("")}</div>` : ""}
    </details>
    ${recent.length ? `<div class="h-head"><h2>Recent</h2><a href="#trades">All</a></div><div class="list">${recent.map(tradeRow).join("")}</div>` : `<div class="card empty"><h3>No trades yet</h3><p>Tap + to log one.</p></div>`}
    ${
      mode
        ? `<div class="card install"><div class="grow"><b>Add to your home screen</b><div class="small muted">${mode === "ios" ? "Tap Share, then Add to Home Screen." : "Opens full screen and works offline."}</div></div>${mode === "prompt" ? `<button class="btn small primary" data-install>Install</button>` : ""}<button class="icon-btn" data-install-hide aria-label="Hide">${icon("close")}</button></div>`
        : ""
    }
  `;

  const canvas = root.querySelector("[data-desk]");
  if (canvas) {
    // This month's curve; early in a month, the last 30 days so the card is never blank.
    let days = dailySeries(month);
    if (days.length < 2) {
      const from = new Date();
      from.setDate(from.getDate() - 30);
      days = dailySeries(all.filter((t) => t.date >= isoDate(from)));
    }
    let eq = 0;
    const pts = days.map(([, p]) => +(eq += p).toFixed(2));
    if (pts.length > 1) lineChart(canvas, days.map(([d]) => d), pts, null, { bare: true });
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
    if (e.target.closest("[data-install]")) {
      if (await install()) toast("Added to your home screen");
    }
    if (e.target.closest("[data-install-hide]")) {
      hideInstall();
      e.target.closest(".install").remove();
    }
  };
}
