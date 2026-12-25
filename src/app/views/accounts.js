// Accounts list, firm scorecard and the account page.
import { app, accountById, txnsFor, saveRecords, saveTrades } from "../store.js";
import { accountMetrics, accountName, STATUS, ACTIVE, cashSummary, INCOME, currentPhase, shortSize, moneyByFirm, ruleWarnings } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, usd0, cls, icon, niceDate, pct, openSheet, toast, seg, bindSeg, segValue, money, rings, info } from "../ui.js";
import { tradeRow } from "./journal.js";
import { accountRow, accountRings, roomTone, metricsFor, sortAccounts } from "./parts.js";
import { openAccountSheet, openTxnSheet } from "../sheets/account.js";
import { lineChart } from "./charts.js";

let tab = "active";
const TABS = [
  { v: "active", l: "Active" },
  { v: "evals", l: "Evals" },
  { v: "funded", l: "Funded" },
  { v: "closed", l: "Closed" },
];
const inTab = (a) =>
  (tab === "active" && ACTIVE.has(a.status)) ||
  (tab === "evals" && ["pending", "eval", "passed"].includes(a.status)) ||
  (tab === "funded" && ["funded", "live"].includes(a.status)) ||
  (tab === "closed" && ["breached", "closed"].includes(a.status));

export function renderAccounts(root) {
  const cash = moneyByFirm(app.accounts, app.txns).total;
  const rows = sortAccounts(metricsFor(app.accounts.filter(inTab)));
  const firms = scorecard();
  root.innerHTML = `
    <div class="topbar"><div><h1>Accounts</h1></div>
      <a class="btn primary small" href="#accounts/new">${icon("plus", 'style="width:16px;height:16px"')} Add</a></div>
    ${cash.in || cash.out ? `<div class="card net-line"><div class="row between" style="align-items:baseline"><span class="label">Net</span><span class="small muted">${cash.out ? pct((cash.net / cash.out) * 100) + " on fees" : ""}</span></div>
      <div class="nl-v num ${cls(cash.net)}">${money(cash.net, { sign: true })}</div>
      <div class="io-bar"><i class="in" style="flex:${Math.max(cash.in, 1)}"></i><i class="out" style="flex:${Math.max(cash.out, 1)}"></i></div>
      <div class="row between small"><span class="pos">In ${money(cash.in)}</span><span class="neg">Out ${money(cash.out)}</span></div></div>` : ""}
    <div class="row" style="margin:16px 0 10px;gap:8px">${seg("acctab", TABS, tab)}<a class="chip-btn" href="#insights/compare" aria-label="Compare accounts">⇆</a></div>
    ${rows.length ? `<div class="list accs">${rows.map(({ a, m }) => accountRow(a, m)).join("")}</div>` : `<div class="empty"><h3>Nothing here</h3></div>`}
    ${firms.length ? `<h2 class="section">By firm</h2><div class="list">${firms
      .map(
        (f) => `<div class="item firm">${rings([{ v: f.decided ? f.passed / f.decided : null, tone: "blue" }], 36)}<div class="grow"><div class="title">${esc(f.name)}</div><div class="meta">${f.decided ? `${f.passed} of ${f.decided} passed` : `${f.n} open`}</div></div>
        <div class="end num ${cls(f.net)}" style="font-weight:650">${money(f.net, { sign: true })}</div></div>`,
      )
      .join("")}</div>` : ""}
  `;
  root.onclick = (e) => {
    const b = e.target.closest('[data-seg="acctab"] button');
    if (b) {
      tab = b.dataset.v;
      renderAccounts(root);
    }
  };
}

function scorecard() {
  const by = new Map();
  for (const a of app.accounts) {
    if (a.firm === "personal" || a.firm === "paper") continue;
    const k = a.firmName || a.firm || "Other";
    const f = by.get(k) || { name: k, n: 0, passed: 0, decided: 0, breached: 0, spent: 0, received: 0, net: 0, ids: [] };
    f.n++;
    f.ids.push(a.id);
    const reached = a.passedAt || a.fundedAt || ["passed", "funded", "live"].includes(a.status);
    if (reached) f.passed++;
    if (reached || a.status === "breached" || a.status === "closed") f.decided++;
    if (a.status === "breached") f.breached++;
    by.set(k, f);
  }
  for (const f of by.values()) {
    const c = cashSummary(app.txns, f.ids.map((id) => ({ id })));
    Object.assign(f, { spent: c.spent, received: c.received, net: c.net });
  }
  return [...by.values()].sort((a, b) => b.n - a.n);
}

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
  const rg = accountRings(a, m);
  const ringItems = [];
  if (m.roomPct != null) ringItems.push({ label: "Drawdown", v: m.roomPct, tone: roomTone(m.roomPct), text: money(m.room), note: `${labelDd(r.ddType)} ${usd0(r.dd)}. Floor ${usd0(m.floor)}${r.lockFloor ? `, stops trailing at ${usd0(r.lockFloor)}` : ""}.` });
  if (m.dll) ringItems.push({ label: "Daily", v: Math.max(0, m.dllRoom / m.dll), tone: m.dllRoom / m.dll < 0.3 ? "neg" : "pos", text: money(m.dllRoom), note: `Daily loss limit ${usd0(m.dll)}.` });
  if (rg.target != null) ringItems.push({ label: "Target", v: rg.target, tone: "blue", text: Math.round(rg.target * 100) + "%", note: `${usd0(Math.max(0, m.pnl))} of ${usd0(m.target)}${m.minDays ? `, ${m.tradingDays} of ${m.minDays} days` : ""}.` });
  if (rg.payout != null) ringItems.push({ label: "Payout", v: rg.payout, tone: "teal", text: Math.round(rg.payout * 100) + "%", note: `${m.winDays ?? m.tradingDays} of ${m.minDays || "?"} days${r.minPayout ? `, min payout ${usd0(r.minPayout)}` : ""}.` });
  if (m.consistencyLimit) ringItems.push({ label: "Consistency", v: m.consistency == null ? 0 : Math.min(1, m.consistency / m.consistencyLimit), tone: m.consistencyOk ? "pos" : "neg", text: m.consistency == null ? "—" : Math.round(m.consistency) + "%", note: `Best day as a share of profit. Limit ${m.consistencyLimit}%.` });
  const warn = ruleWarnings(a, m)[0];
  const banner = warn
    ? `<div class="banner ${warn.level >= 2 ? "warn" : ""}"><div class="grow">${esc(warn.text[0].toUpperCase() + warn.text.slice(1))}</div></div>`
    : m.hints.find((h) => h.kind === "passed" || h.kind === "payout")
      ? `<div class="banner good"><div class="grow">${m.hints.find((h) => h.kind === "passed") ? "Target reached" : "Payout looks ready"}</div></div>`
      : a.autoCreated && !a.checked
        ? `<div class="banner"><div class="grow">Read as ${esc([a.firmName, a.planName, a.size ? shortSize(a.size) : ""].filter(Boolean).join(" "))}${info(a.sourceLabel ? "From the name: " + a.sourceLabel : "Set up from its name")}</div><button class="btn small primary" data-looks-right>Looks right</button></div>`
        : "";
  const next = (NEXT[a.status] || [])[0];
  const more = (NEXT[a.status] || []).slice(1);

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
    <div class="topbar"><div class="grow"><h1 class="ellipsis">${esc(accountName(a))}</h1><div class="sub"><span class="pill s-${a.status}">${STATUS[a.status].label}</span></div></div>
      <button class="icon-btn" data-edit aria-label="Edit">${icon("edit")}</button></div>
    ${banner}
    <div class="acc-head"><div><div class="label">${a.size ? "Balance" : "Net"}</div><div class="ah-v num">${a.size ? money(m.balance) : `<span class="${cls(m.pnl)}">${money(m.pnl, { sign: true })}</span>`}</div></div>
      <div class="end"><div class="label">Today</div><div class="num ${cls(m.todayPnl)}" style="font-weight:650;font-size:19px">${money(m.todayPnl, { sign: true })}</div></div></div>
    ${next || more.length ? `<div class="row" style="gap:8px;margin-top:10px">${next ? `<button class="btn small ${next[0] === "breached" ? "danger" : "primary"}" data-status="${next[0]}">${esc(next[1])}</button>` : ""}${more.length ? `<button class="icon-btn" data-more-status aria-label="More">${icon("more")}</button>` : ""}</div>` : ""}
    ${ringItems.length ? `<div class="ring-row">${ringItems.map((x) => `<div class="rr">${rings([{ v: x.v, tone: x.tone }], 64)}<b class="num">${esc(x.text)}</b><span>${esc(x.label)}${info(x.note)}</span></div>`).join("")}</div>` : a.firm !== "personal" ? `<div class="banner" style="margin-top:12px"><div class="grow">No rules yet</div><button class="btn small" data-edit>Add rules</button></div>` : ""}
    ${m.daily.length > 1 ? `<div class="card chart-card" style="margin-top:14px"><div class="chart-box"><canvas data-chart></canvas></div></div>` : ""}
    <details class="fold"><summary><span>Money</span><span class="num">In ${money(cash.received)} · Out ${money(cash.spent)} · <b class="${cls(cash.net)}">${money(cash.net, { sign: true })}</b></span></summary>
      <div class="row" style="gap:8px;margin:4px 2px 10px"><button class="btn small" data-add-txn="Payout">Add payout</button><button class="btn small" data-add-txn="Reset fee">Add fee</button></div>
      ${txns.length ? `<div class="list">${txns
        .map((t) => `<button class="item" data-txn="${t.id}"><div class="grow"><div class="title">${esc(t.type)}${t.pending ? ` <span class="pill">Requested</span>` : ""}</div><div class="meta">${esc(niceDate(t.date))}</div></div><div class="end num ${INCOME.has(t.type) ? "pos" : ""}">${INCOME.has(t.type) ? "+" : "−"}${money(t.amount)}</div></button>`)
        .join("")}</div>` : ""}
    </details>
    <details class="fold"><summary><span>Details</span></summary>
      <div class="card"><dl class="kv">
        <dt>Account ID</dt><dd>${esc(a.label)}</dd>${a.platform ? `<dt>Platform</dt><dd>${esc(a.platform)}</dd>` : ""}
        <dt>Price paid</dt><dd>${a.cost != null ? usd0(a.cost) : "—"}${a.fundedBy ? ` · ${esc(a.fundedBy)}` : ""}</dd>
        ${dates.map(([k, d]) => `<dt>${esc(k)}</dt><dd>${esc(niceDate(d))}</dd>`).join("")}${lifeDays != null ? `<dt>Duration</dt><dd>${lifeDays} days</dd>` : ""}
      </dl></div>
      ${a.firm !== "personal" ? `<div class="card"><dl class="kv">
        <dt>Stage</dt><dd>${{ eval: "Evaluation", funded: "Funded", live: "Live" }[currentPhase(a)]}</dd>
        ${row("Start balance", r.start && usd0(r.start))}${row("Profit target", r.target && usd0(r.target))}${row("Max drawdown", r.dd && `${usd0(r.dd)} ${labelDd(r.ddType).toLowerCase()}`)}
        ${row("Stops trailing at", r.lockFloor && usd0(r.lockFloor))}${row("Daily loss limit", r.dll && usd0(r.dll))}${row("Consistency", r.consistency && r.consistency + "%")}
        ${row("Minimum days", r.minDays)}${row("Max size", r.maxContracts)}${row("Profit split", r.split)}${row("Min payout", r.minPayout && usd0(r.minPayout))}${row("Payout cap", r.payoutCap && usd0(r.payoutCap))}
      </dl></div>` : ""}
      ${a.notes ? `<div class="card" style="white-space:pre-wrap">${esc(a.notes)}</div>` : ""}
    </details>
    <div class="h-head"><h2>Trades</h2><span class="row" style="gap:14px">${allTrades.length > 1 ? `<button class="link" data-move>Move</button>` : ""}${allTrades.length > 5 ? `<button class="link" data-all-trades>All ${allTrades.length}</button>` : ""}</span></div>
    ${allTrades.length ? `<div class="list" data-trade-list>${allTrades.slice(0, 5).map(tradeRow).join("")}</div>` : `<div class="empty"><p>No trades yet</p></div>`}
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
    if (st) await setStatus(st);
    clickMore(e);
  };
  async function setStatus(st) {
    {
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
  }
  function clickMore(e) {
    const add = e.target.closest("[data-add-txn]")?.dataset.addTxn;
    if (add) openTxnSheet(a, null, add);
    const tx = e.target.closest("[data-txn]")?.dataset.txn;
    if (tx) openTxnSheet(a, app.txns.find((t) => t.id === tx));
    if (e.target.closest("[data-move]")) openMoveSheet(a, allTrades);
    if (e.target.closest("[data-all-trades]")) {
      root.querySelector("[data-trade-list]").innerHTML = allTrades.slice(0, 300).map(tradeRow).join("");
      e.target.closest("[data-all-trades]").remove();
    }
    if (e.target.closest("[data-more-status]")) {
      const body = document.createElement("div");
      body.innerHTML = `<div class="list" style="margin-top:12px">${more.map(([s2, l]) => `<button class="item" data-pick="${s2}"><div class="grow title ${s2 === "breached" ? "neg" : ""}">${esc(l)}</div></button>`).join("")}</div>`;
      const d = openSheet({ title: "Change status", body, cancelLabel: "Close" });
      body.onclick = (ev) => {
        const p2 = ev.target.closest("[data-pick]")?.dataset.pick;
        if (!p2) return;
        d.close();
        setStatus(p2);
      };
    }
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
