// Money: when payouts are coming (a two-week strip and one row per account), and what each account cost against what it paid.
import { app } from "../store.js";
import { ACTIVE, accountMetrics, cashSummary } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, money, cls, icon, niceDate } from "../ui.js";
import { accountTag, shortName, payoutPlan, plusDays } from "../status.js";
import { isTradingDay, tradingToday } from "../market.js";
import { openTxnSheet } from "../sheets/account.js";
import { banners } from "./journal.js";
import { syncStatus } from "../store.js";

let tab = "payouts";
let pickDay = null;

export function renderMoney(root) {
  const today = tradingToday();
  const props = app.accounts.filter((a) => a.firm !== "personal" && a.firm !== "paper");
  const active = props.filter((a) => ACTIVE.has(a.status) && a.status !== "pending");
  const plans = active.map((a) => {
    const m = accountMetrics(a, app.trades, app.txns);
    return { a, m, p: payoutPlan(a, m, today) };
  });
  const readyTotal = plans.filter((x) => x.p.ready).reduce((s, x) => s + (x.p.amount || 0), 0);
  const end = plusDays(today, 13);
  const soonTotal = plans.filter((x) => x.p.date && x.p.date <= end).reduce((s, x) => s + (x.p.amount || 0), 0);
  const days = Array.from({ length: 14 }, (_, i) => plusDays(today, i));
  const payDays = new Set(plans.filter((x) => x.p.date).map((x) => x.p.date));
  const rows = plans
    .filter((x) => !pickDay || x.p.date === pickDay)
    .sort((x, y) => (y.p.ready - x.p.ready) || (x.p.date || "9999").localeCompare(y.p.date || "9999"));

  const costs = props
    .map((a) => ({ a, c: cashSummary(app.txns, [a]) }))
    .filter((x) => x.c.spent || x.c.received)
    .sort((x, y) => y.c.net - x.c.net);
  const total = cashSummary(app.txns, props);
  const name = (a) => `${esc(shortName(a))} <span class="f-tag">${esc(accountTag(a))}</span>`;

  root.innerHTML = `
    <a class="back" href="#accounts">${icon("back", 'style="width:18px;height:18px"')} Accounts</a>
    <div class="topbar"><div class="grow"><h1>Money</h1></div></div>
    ${banners(syncStatus())}
    <div class="f-seg" role="group" aria-label="Show" style="--n:2;--i:${tab === "payouts" ? 0 : 1}"><i class="thumb" aria-hidden="true"></i><button type="button" data-tab="payouts" aria-pressed="${tab === "payouts"}">Payouts</button><button type="button" data-tab="cost" aria-pressed="${tab === "cost"}">Cost per account</button></div>
    ${
      tab === "payouts"
        ? `<div class="money-strip two" style="margin-top:12px"><span><i>Ready now</i><b class="num pos">${money(readyTotal)}</b></span><span><i>Next 2 weeks</i><b class="num">${money(soonTotal)}</b></span></div>
      <div class="pay-strip" role="group" aria-label="Next two weeks">${days
        .map((d) => {
          const dt = new Date(d + "T12:00:00Z");
          return `<button type="button" class="pd${isTradingDay(d) ? "" : " off"}${d === today ? " today" : ""}${pickDay === d ? " on" : ""}" data-pday="${d}" aria-pressed="${pickDay === d}" aria-label="${esc(niceDate(d))}${payDays.has(d) ? ", payout" : ""}"><i>${"SMTWTFS"[dt.getUTCDay()]}</i><b>${dt.getUTCDate()}</b>${payDays.has(d) ? "<span></span>" : ""}</button>`;
        })
        .join("")}</div>
      ${pickDay ? `<button type="button" class="link" data-pday="" style="margin:4px 2px 0">Show all</button>` : ""}
      <section class="panel" style="margin-top:12px"><div class="f-list">${
        rows.length
          ? rows
              .map(({ a, p }) => `<div class="f-row"><span class="f-main"><span class="f-title wraps">${name(a)}</span><span class="f-line ${p.ready ? "pos" : ""}">${esc(p.when)}</span></span>
            <span class="pay-end">${p.amount != null ? `<b class="num">${money(p.amount)}</b>` : ""}${p.ready ? `<button type="button" class="btn good small" data-request="${esc(a.id)}">Request</button>` : ""}</span></div>`)
              .join("")
          : `<div class="f-empty">${pickDay ? "No payouts expected that day" : "No funded accounts yet"}</div>`
      }</div></section>
      <p class="plan-note">Amounts are after the profit split and payout cap. Dates assume a winning day each trading day.</p>`
        : `<div class="money-strip" style="margin-top:12px"><span><i>Spent</i><b class="num">${money(total.spent)}</b></span><span><i>Paid out</i><b class="num pos">${money(total.received)}</b></span><span><i>Net</i><b class="num ${cls(total.net)}">${money(total.net, { sign: true })}</b></span></div>
      <section class="panel" style="margin-top:12px"><div class="f-list">${
        costs.length
          ? costs
              .map(({ a, c }) => {
                const back = c.spent ? c.received / c.spent : c.received ? Infinity : 0;
                return `<a class="f-row cost-row" href="#account/${esc(a.id)}"><span class="f-main"><span class="f-title wraps">${name(a)}</span><span class="f-line">Cost ${money(c.spent)}, paid you ${money(c.received)}</span>
                <span class="cost-bar"><i class="${back >= 1 ? "ok" : "short"}" style="width:${Math.min(100, back * 100).toFixed(0)}%"></i></span></span>
                <span class="cost-end"><b class="num ${cls(c.net)}">${money(c.net, { sign: true })}</b><span class="${back >= 1 ? "pos" : "muted"}">${back >= 1 ? (back === Infinity ? "Paid you" : `Returned ${back.toFixed(1)}x`) : "Not paid back yet"}</span></span></a>`;
              })
              .join("")
          : `<div class="f-empty">No fees or payouts logged yet</div>`
      }</div></section>
      <p class="plan-note">Costs include evaluation, reset and activation fees and anything else you log against the account.</p>`
    }`;

  root.onclick = (e) => {
    const t = e.target.closest("[data-tab]")?.dataset.tab;
    if (t) return (tab = t), renderMoney(root);
    const d = e.target.closest("[data-pday]");
    if (d) return (pickDay = d.dataset.pday && d.dataset.pday !== pickDay ? d.dataset.pday : null), renderMoney(root);
    const rq = e.target.closest("[data-request]")?.dataset.request;
    if (rq) openTxnSheet(app.accounts.find((a) => a.id === rq), null, "Payout");
  };
}
