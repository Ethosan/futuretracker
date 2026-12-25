// Accounts list, firm scorecard and the account page.
import { app, accountById, txnsFor, saveRecords, saveTrades } from "../store.js";
import { accountMetrics, accountName, STATUSES, STATUS, ACTIVE, cashSummary, INCOME, currentPhase, shortSize, tradesForAccount } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, usd, usd0, cls, icon, niceDate, pct, openSheet, toast, seg, bindSeg, segValue } from "../ui.js";
import { accountCard, accountsDash, tradeRow } from "./journal.js";
import { openAccountSheet, openTxnSheet } from "../sheets/account.js";
import { lineChart } from "./charts.js";

let tab = "active";
let layout = "list";
const TABS = [
  { v: "active", l: "Active" },
  { v: "evals", l: "Evals" },
  { v: "funded", l: "Funded" },
  { v: "closed", l: "Closed" },
  { v: "all", l: "All" },
];
const inTab = (a) =>
  tab === "all" ||
  (tab === "active" && ACTIVE.has(a.status)) ||
  (tab === "evals" && ["pending", "eval", "passed"].includes(a.status)) ||
  (tab === "funded" && ["funded", "live"].includes(a.status)) ||
  (tab === "closed" && ["breached", "closed"].includes(a.status));
const ORDER = Object.fromEntries(STATUSES.map((s, i) => [s.id, i]));

export function renderAccounts(root) {
  const cash = cashSummary(app.txns);
  const list = app.accounts
    .filter(inTab)
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.purchasedAt || "").localeCompare(a.purchasedAt || ""));
  const firms = scorecard();
  root.innerHTML = `
    <div class="topbar"><div><h1>Accounts</h1><div class="sub">${app.accounts.filter((a) => ACTIVE.has(a.status)).length} active · ${app.accounts.length} in total</div></div>
      <a class="btn primary small" href="#accounts/new">${icon("plus", 'style="width:16px;height:16px"')} Add</a></div>
    <div class="grid four">
      ${stat("Spent on fees", usd0(cash.spent))}
      ${stat("Paid out", usd0(cash.received), cash.pending ? usd0(cash.pending) + " requested" : "")}
      ${stat("Net", `<span class="${cls(cash.net)}">${usd0(cash.net, true)}</span>`)}
      ${stat("Return on fees", cash.spent ? pct((cash.net / cash.spent) * 100) : "—")}
    </div>
    <div class="row" style="margin:18px 0 12px">${seg("acctab", TABS, tab)}</div>
    <div class="row between" style="margin:0 2px 10px"><span class="small muted">${list.length} shown</span>${seg("layout", [{ v: "list", l: "List" }, { v: "cards", l: "Cards" }], layout).replace('class="seg"', 'class="seg inline"')}</div>
    ${!list.length ? `<div class="empty"><h3>Nothing here</h3><p>Accounts you add show up by status.</p></div>` : layout === "list" ? accountsDash(list.map((a) => ({ a, m: accountMetrics(a, app.trades, app.txns) }))) : `<div class="grid cards">${list.map((a) => accountCard(a, accountMetrics(a, app.trades, app.txns))).join("")}</div>`}
    ${firms.length ? `<h2 class="section">By firm</h2><div class="list">${firms
      .map(
        (f) => `<div class="item"><div class="grow"><div class="title">${esc(f.name)}</div><div class="meta">${f.n} account${f.n === 1 ? "" : "s"} · ${f.passed}/${f.decided || 0} passed${f.breached ? ` · ${f.breached} breached` : ""} · trading ${usd(f.pnl, { cents: false })}</div></div>
        <div class="end"><div class="num ${cls(f.net)}" style="font-weight:600">${usd0(f.net, true)}</div><div class="meta">${usd0(f.spent)} in · ${usd0(f.received)} out</div></div></div>`,
      )
      .join("")}</div><p class="caption">Net is payouts and refunds minus fees. Passed counts evaluations that reached funded or passed, out of those that finished.</p>` : ""}
  `;
  root.onclick = (e) => {
    const b = e.target.closest('[data-seg="acctab"] button');
    if (b) {
      tab = b.dataset.v;
      renderAccounts(root);
    }
    const l = e.target.closest('[data-seg="layout"] button');
    if (l) {
      layout = l.dataset.v;
      renderAccounts(root);
    }
  };
}

function scorecard() {
  const by = new Map();
  for (const a of app.accounts) {
    if (a.firm === "personal") continue;
    const k = a.firmName || a.firm || "Other";
    const f = by.get(k) || { name: k, n: 0, passed: 0, decided: 0, breached: 0, spent: 0, received: 0, net: 0, pnl: 0, ids: [] };
    f.n++;
    f.ids.push(a.id);
    const reached = a.passedAt || a.fundedAt || ["passed", "funded", "live"].includes(a.status);
    if (reached) f.passed++;
    if (reached || a.status === "breached" || a.status === "closed") f.decided++;
    if (a.status === "breached") f.breached++;
    f.pnl += tradesForAccount(a, app.trades).reduce((s, t) => s + t.netPnl, 0);
    by.set(k, f);
  }
  for (const f of by.values()) {
    const c = cashSummary(app.txns, f.ids.map((id) => ({ id })));
    Object.assign(f, { spent: c.spent, received: c.received, net: c.net });
  }
  return [...by.values()].sort((a, b) => b.n - a.n);
}

const stat = (label, value, hint = "") =>
  `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${esc(hint)}</div>` : ""}</div>`;

const NEXT = {
  pending: [["eval", "Activate"]],
  eval: [["passed", "Mark passed"], ["breached", "Mark breached"]],
  passed: [["funded", "Mark funded"], ["breached", "Mark breached"]],
  funded: [["live", "Moved to live"], ["breached", "Mark breached"], ["closed", "Close"]],
  live: [["breached", "Mark breached"], ["closed", "Close"]],
  breached: [["eval", "Reset and restart"]],
  closed: [],
};
const DATE_FOR = { eval: "activatedAt", passed: "passedAt", funded: "fundedAt", live: "liveAt", breached: "breachedAt", closed: "closedAt" };

export function renderAccount(root, id) {
  const a = accountById(id);
  if (!a) {
    root.innerHTML = `<a class="back" href="#accounts">${icon("back", 'style="width:18px;height:18px"')} Accounts</a><div class="empty"><h3>Account not found</h3></div>`;
    return;
  }
  const m = accountMetrics(a, app.trades, app.txns);
  const r = m.rules;
  const txns = txnsFor(a.id);
  const allTrades = app.enriched.filter((t) => t.account === a.label).sort((x, y) => (y.date + (y.entryTime || "")).localeCompare(x.date + (x.entryTime || "")));
  const cash = cashSummary(app.txns, [a]);
  const meterRows = [];
  if (m.roomPct != null)
    meterRows.push(meter("Drawdown room", `${usd0(m.room)} above ${usd0(m.floor)}`, m.roomPct, m.roomPct < 0.25 ? "neg" : m.roomPct < 0.5 ? "warn" : "pos", `${labelDd(r.ddType)} ${usd0(r.dd)}${r.lockFloor ? `, stops trailing at ${usd0(r.lockFloor)}` : ""}${r.ddType === "intraday" ? ". Worked out from closed trades, so open-trade dips aren't included." : ""}`));
  if (m.phase === "eval" && m.target) meterRows.push(meter("Profit target", `${usd0(Math.max(0, m.pnl))} of ${usd0(m.target)}`, Math.min(1, m.targetPct), "pos"));
  if (m.dll) meterRows.push(meter("Daily loss left today", `${usd0(m.dllRoom)} of ${usd0(m.dll)}`, Math.max(0, m.dllRoom / m.dll), m.dllRoom / m.dll < 0.3 ? "neg" : "pos"));
  if (m.consistencyLimit)
    meterRows.push(meter("Consistency", m.consistency == null ? "No profit yet" : `Best day is ${pct(m.consistency)} of profit, limit ${m.consistencyLimit}%`, m.consistency == null ? 0 : Math.min(1, m.consistency / m.consistencyLimit), m.consistencyOk ? "pos" : "neg"));
  if (m.minDays) meterRows.push(meter(m.phase === "eval" ? "Trading days" : "Winning days this payout cycle", m.phase === "eval" ? `${m.tradingDays} of ${m.minDays}` : `${m.winDays ?? 0} of ${m.minDays}${r.winningDayMin ? ` (days ≥ ${usd0(r.winningDayMin)})` : ""}`, Math.min(1, (m.phase === "eval" ? m.tradingDays : m.winDays || 0) / m.minDays), "pos"));

  const dates = [
    ["Bought", a.purchasedAt],
    ["Activated", a.activatedAt],
    ["Passed", a.passedAt],
    ["Funded", a.fundedAt],
    ["Live", a.liveAt],
    ["Breached", a.breachedAt],
    ["Closed", a.closedAt],
    ...(a.resets || []).map((d) => ["Reset", d]),
  ].filter(([, d]) => d).sort((x, y) => x[1].localeCompare(y[1]));
  const end = a.breachedAt || a.closedAt || isoDate();
  const lifeDays = a.purchasedAt ? Math.round((new Date(end) - new Date(a.purchasedAt)) / 864e5) : null;

  root.innerHTML = `
    <a class="back" href="#accounts">${icon("back", 'style="width:18px;height:18px"')} Accounts</a>
    <div class="topbar"><div class="grow"><h1 class="ellipsis">${esc(accountName(a))}</h1><div class="sub">${esc(a.label)}${a.platform ? " · " + esc(a.platform) : ""} · <span class="pill s-${a.status}">${STATUS[a.status].label}</span></div></div>
      <button class="btn small" data-edit>${icon("edit", 'style="width:16px;height:16px"')} Edit</button></div>
    ${a.autoCreated && !a.checked ? `<div class="card nudge" style="margin-top:10px"><div class="grow"><b>Set up from its name</b><div class="small muted">${a.sourceLabel ? `"${esc(a.sourceLabel)}" read as ` : ""}${esc([a.firmName, a.planName, a.size ? shortSize(a.size) : ""].filter(Boolean).join(" "))}. Is that right?</div></div><button class="btn small primary" data-looks-right>Looks right</button></div>` : ""}
    ${m.hints.map((h) => `<div class="hint-line ${h.kind}">${esc(h.text)}</div>`).join("")}
    <div class="row wrap" style="margin-top:12px">${(NEXT[a.status] || []).map(([s, l]) => `<button class="btn small ${s === "breached" ? "danger" : ""}" data-status="${s}">${esc(l)}</button>`).join("")}</div>
    <div class="grid four" style="margin-top:14px">
      ${stat(a.size ? "Balance" : "Net P&L", a.size ? usd0(m.balance) : `<span class="${cls(m.pnl)}">${usd(m.pnl)}</span>`, m.from ? "Since " + niceDate(m.from) : "")}
      ${stat(m.phase === "eval" ? "Profit" : "Profit this stage", `<span class="${cls(m.pnl)}">${usd(m.pnl, { cents: false })}</span>`, `${m.trades} trades · ${m.tradingDays} days`)}
      ${stat("Today", `<span class="${cls(m.todayPnl)}">${usd(m.todayPnl, { cents: false })}</span>`)}
      ${stat("Paid out", usd0(cash.received), cash.pending ? usd0(cash.pending) + " requested" : m.payouts ? m.payouts + " payouts" : "")}
    </div>
    ${meterRows.length ? `<div class="card" style="margin-top:12px"><div class="meters" style="margin-top:0">${meterRows.join("")}</div></div>` : a.firm !== "personal" ? `<div class="banner" style="margin-top:12px"><div class="grow">Add the plan, size and rules to see drawdown, target and payout tracking.</div><button class="btn small" data-edit>Add rules</button></div>` : ""}
    ${m.daily.length > 1 ? `<div class="card" style="margin-top:12px"><div class="small muted" style="margin-bottom:8px">Balance by day</div><div class="chart-box"><canvas data-chart></canvas></div></div>` : ""}
    <h2 class="section">Money <span class="row"><button class="link" data-add-txn="Payout">Add payout</button><button class="link" data-add-txn="Reset fee" style="margin-left:14px">Add fee</button></span></h2>
    <div class="card"><dl class="kv">
      <dt>Price paid</dt><dd>${a.cost != null ? usd0(a.cost) : "—"}${a.fundedBy ? ` · ${esc(a.fundedBy)}` : ""}</dd>
      <dt>All fees</dt><dd>${usd0(cash.spent)}</dd>
      <dt>Payouts received</dt><dd>${usd0(cash.received)}</dd>
      <dt>Net</dt><dd class="${cls(cash.net)}">${usd0(cash.net, true)}</dd>
      ${r.split ? `<dt>Profit split</dt><dd>${esc(r.split)}</dd>` : ""}
      ${r.minPayout || r.payoutCap ? `<dt>Payouts</dt><dd>${[r.minPayout ? "min " + usd0(r.minPayout) : "", r.payoutCap ? "cap " + usd0(r.payoutCap) : ""].filter(Boolean).join(", ")}</dd>` : ""}
    </dl></div>
    ${txns.length ? `<div class="list" style="margin-top:12px">${txns
      .map((t) => `<button class="item" data-txn="${t.id}"><div class="grow"><div class="title">${esc(t.type)}${t.pending ? ` <span class="pill">Requested</span>` : ""}</div><div class="meta">${esc(niceDate(t.date))}${t.note ? " · " + esc(t.note) : ""}</div></div><div class="end num ${INCOME.has(t.type) ? "pos" : ""}">${INCOME.has(t.type) ? "+" : "−"}${usd0(t.amount)}</div></button>`)
      .join("")}</div>` : ""}
    <h2 class="section">Timeline</h2>
    <div class="card"><dl class="kv">${dates.map(([k, d]) => `<dt>${esc(k)}</dt><dd>${esc(niceDate(d))}</dd>`).join("")}${lifeDays != null ? `<dt>Duration</dt><dd>${lifeDays} days</dd>` : ""}</dl></div>
    ${a.firm !== "personal" ? `<h2 class="section">Rules</h2><div class="card"><dl class="kv">
      <dt>Stage</dt><dd>${{ eval: "Evaluation", funded: "Funded", live: "Live" }[currentPhase(a)]}</dd>
      ${row("Start balance", r.start && usd0(r.start))}${row("Profit target", r.target && usd0(r.target))}${row("Max drawdown", r.dd && `${usd0(r.dd)} ${labelDd(r.ddType).toLowerCase()}`)}
      ${row("Stops trailing at", r.lockFloor && usd0(r.lockFloor))}${row("Daily loss limit", r.dll && usd0(r.dll))}${row("Consistency", r.consistency && r.consistency + "%")}
      ${row("Minimum days", r.minDays)}${row("Max size", r.maxContracts)}
    </dl><p class="caption" style="margin:10px 0 0">${a.plan ? "From the firm's published rules when you added it. Edit to match your account." : "Entered by you."}</p></div>` : ""}
    ${a.notes ? `<h2 class="section">Notes</h2><div class="card" style="white-space:pre-wrap">${esc(a.notes)}</div>` : ""}
    <h2 class="section">Trades <span class="row">${allTrades.length ? `<button class="link" data-move>Move trades</button>` : ""}</span></h2>
    ${allTrades.length ? `<div class="list">${allTrades.slice(0, 200).map(tradeRow).join("")}</div>` : `<div class="empty"><p>No trades with Account ID “${esc(a.label)}” yet.</p></div>`}
  `;
  const canvas = root.querySelector("[data-chart]");
  if (canvas) {
    let bal = m.start;
    lineChart(canvas, m.daily.map(([d]) => d), m.daily.map(([, p]) => (bal += p)), m.floor != null ? m.floor : null);
  }
  root.onclick = async (e) => {
    if (e.target.closest("[data-edit]")) openAccountSheet(a, () => {});
    if (e.target.closest("[data-looks-right]")) {
      await saveRecords([{ ...a, checked: true }]);
      toast("Thanks, noted");
    }
    const st = e.target.closest("[data-status]")?.dataset.status;
    if (st) {
      const upd = { ...a, status: st };
      const k = DATE_FOR[st];
      if (st === "eval" && a.status === "breached") upd.resets = [...(a.resets || []), isoDate()];
      else if (k && !upd[k]) upd[k] = isoDate();
      if (st === "breached" || st === "closed") {
        const pending = app.txns.filter((t) => t.accountId === a.id && t.pending);
        if (pending.length) toast(`${pending.length} requested payout still open on this account.`);
      }
      await saveRecords(upd);
      toast(STATUS[st].label);
      if (st === "eval" && a.status === "breached") openTxnSheet(a, null, "Reset fee");
    }
    const add = e.target.closest("[data-add-txn]")?.dataset.addTxn;
    if (add) openTxnSheet(a, null, add);
    const tx = e.target.closest("[data-txn]")?.dataset.txn;
    if (tx) openTxnSheet(a, app.txns.find((t) => t.id === tx));
    if (e.target.closest("[data-move]")) openMoveSheet(a, allTrades);
  };
}

const row = (k, v) => (v ? `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>` : "");
const labelDd = (t) => ({ eod: "End of day trailing", intraday: "Intraday trailing", static: "Static" })[t] || "Trailing";
const meter = (label, value, frac, tone, note = "") =>
  `<div class="meter"><div class="row between"><span>${esc(label)}</span><span class="num muted">${esc(value)}</span></div><div class="bar ${tone}"><i style="width:${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%"></i></div>${note ? `<div class="tiny faint">${esc(note)}</div>` : ""}</div>`;

// Splits trades that were logged under one label (like the old "Prop") into the right accounts by date.
function openMoveSheet(a, trades) {
  const dates = trades.map((t) => t.date).sort();
  const others = app.accounts.filter((x) => x.id !== a.id);
  const body = document.createElement("form");
  body.innerHTML = `
    <p class="form-note" style="margin-top:14px">Moves trades from ${esc(accountName(a))} to another account. Useful when old trades were all logged as “Prop”.</p>
    <div class="form-group">
      <div class="field"><label for="mv-to">Move to</label><select id="mv-to" name="to">${others.map((x) => `<option value="${x.id}">${esc(accountName(x))} · ${esc(x.label)}</option>`).join("")}</select></div>
      <div class="field"><label for="mv-from">From</label><input id="mv-from" type="date" name="from" value="${dates[0] || ""}"></div>
      <div class="field"><label for="mv-until">Until</label><input id="mv-until" type="date" name="until" value="${dates.at(-1) || ""}"></div>
    </div>
    <div style="margin-top:12px">${seg("ins", [{ v: "", l: "All" }, ...[...new Set(trades.map((t) => t.instrument))].map((i) => ({ v: i, l: i }))], "")}</div>
    <p class="form-note" data-count></p>`;
  const pick = () => {
    const f = body.elements;
    const ins = segValue(body, "ins");
    return trades.filter((t) => t.date >= f.from.value && t.date <= f.until.value && (!ins || t.instrument === ins));
  };
  const count = () => (body.querySelector("[data-count]").textContent = `${pick().length} trades will move.`);
  bindSeg(body, count);
  body.addEventListener("input", count);
  count();
  if (!others.length) return toast("Add the account to move them to first.", true);
  openSheet({
    title: "Move trades",
    body,
    doneLabel: "Move",
    onDone: async () => {
      const to = accountById(body.elements.to.value);
      const list = pick();
      if (!to || !list.length) return false;
      await saveTrades(list.map((t) => ({ ...t, account: to.label })));
      toast(`${list.length} trades moved to ${accountName(to)}`);
    },
  });
}

export { shortSize };
