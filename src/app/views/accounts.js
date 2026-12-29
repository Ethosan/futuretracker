import { ruleSummary } from "../rule-summary.js";
import { captureBanner, cycleJournal,mountBoard } from "./briefing.js";
import { shareResults } from "../sheets/results.js";
import { accountSources } from "../ruleSources.js";
// Accounts list and the account page.
import { app, accountById, txnsFor, saveRecords, saveTrades, syncStatus } from "../store.js";
import { smartConfig, sizeLimit } from "../smart.js";
import { accountMetrics, accountName, nameParts, STATUS, ACTIVE, cashSummary, INCOME, phaseStart, shortSize, moneyByFirm, ruleWarnings } from "../model.js";
import { isoDate } from "../../format.js";
import { esc, usd0, cls, icon, niceDate, pct, openSheet, toast, seg, bindSeg, segValue, money, rings, info } from "../ui.js";
import { tradeRow, banners } from "./journal.js";
import { openTradeSheet } from "../sheets/trade.js";
import { accountRings, roomTone, metricsFor, accountState, accountTag, firmOf, phaseWord, folderRow, pinCard, accMark, firmTile } from "./parts.js";
import { openMarkSheet } from "../sheets/mark.js";
import { openAccountSheet, openTxnSheet } from "../sheets/account.js";
import { lineChart } from "./charts.js";
import { guardPanel,bindGuard } from "./guard.js";

// Built for many accounts: money strip, a sticky search and filter, a few pinned cards, then one folder per firm.
// Tapping a row opens it in place with its three numbers and the next thing to do.
let filter = "all";
let query = "";
let openRow = null;
const closedFolders = new Set();
const RANK = { care: 0, payout: 1, ok: 2 };
const FILTERS = ["all", "eval", "funded"];
const isEval = (a) => ["pending", "eval", "passed"].includes(a.status);
const isFunded = (a) => ["funded", "live"].includes(a.status);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The three lines and the main action for an open row.
// "Up to 3 MNQ today": one full stop at that size stays inside today's room.
function sizeLine(a, m) {
  if (!smartConfig(app.settings).size) return null;
  const mine = app.trades.filter((t) => t.account === a.label);
  const z = sizeLimit(a, m, mine, app.trades);
  if (!z) return null;
  return ["Size today", z.n ? `Up to ${z.n} ${z.instrument}` : "No room today"];
}

function rowDetail(a, m, s) {
  const lines = [];
  const size = sizeLine(a, m);
  if (size) lines.push(size);
  if (m.room != null) lines.push(["Drawdown room", `${money(Math.max(0, m.room))} of ${money(m.rules?.dd || 0)}`]);
  if (m.phase === "funded") {
    if (!m.rules?.reviewPayout && m.rules?.minPayout) lines.push(["Payout threshold", `${money(Math.max(0, m.cyclePnl))} of ${money((m.guard?.target || Number(m.rules.minPayout)))}`]);
    lines.push(["Payout", m.rules?.reviewPayout ? "Verify with firm" : s.group === "payout" ? "Ready now" : m.minDays && m.winDays != null ? `${m.winDays} of ${m.minDays} days` : "Not ready yet"]);
  } else if (m.phase === "eval") {
    if (m.target) lines.push(["Profit target", `${money(Math.max(0, m.pnl))} of ${money(m.target)}`]);
    lines.push(["Payout", "After you pass"]);
  } else lines.push(["Today", money(m.todayPnl, { sign: true })]);
  const main = s.group === "payout" ? `<button type="button" class="btn good" data-payout="${esc(a.id)}">Request payout</button>` : `<button type="button" class="btn primary" data-log="${esc(a.label)}">Log a trade</button>`;
  return `<dl class="rd">${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd class="num">${esc(v)}</dd>`).join("")}</dl>
    <div class="rd-act">${main}<a class="btn" href="#account/${esc(a.id)}">See rules</a><button type="button" class="btn" data-edit-account="${esc(a.id)}">Edit account</button></div>`;
}

export function renderAccounts(root) {
  const active = app.accounts.filter((a) => ACTIVE.has(a.status));
  const done = app.accounts.filter((a) => !ACTIVE.has(a.status));
  const cash = moneyByFirm(app.accounts, app.txns).total;
  const firms = new Set(active.filter((a) => a.firm !== "personal" && a.firm !== "paper").map(firmOf));
  const n = { all: active.length, eval: active.filter(isEval).length, funded: active.filter(isFunded).length };
  root.innerHTML = `
    <div class="topbar accounts-head"><div class="grow"><h1>Accounts</h1><div class="sub">${n.all} active${firms.size ? ` at ${firms.size} ${firms.size === 1 ? "firm" : "firms"}` : ""}</div></div>
      <button class="icon-btn" data-results aria-label="Share account results" title="Share results"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="22" height="22" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2"/></svg></button>
      <a class="icon-btn" href="#insights/compare" aria-label="Compare accounts">${icon("compare")}</a>
      <a class="icon-btn solid" href="#accounts/new" aria-label="Add an account">${icon("plus")}</a></div>
    ${banners(syncStatus())}
    ${captureBanner()}
    ${cash.in || cash.out ? `<a class="money-strip" href="#money">
      <span><i>Spent</i><b class="num">${money(cash.out)}</b></span>
      <span><i>Paid out</i><b class="num pos">${money(cash.in)}</b></span>
      <span><i>Net</i><b class="num ${cls(cash.net)}">${money(cash.net, { sign: true })}</b></span></a>` : ""}
    <div class="sticky-bar">
      <label class="search">${icon("search")}<span class="sr">Search accounts</span><input type="search" data-q placeholder="Firm, size or number" value="${esc(query)}" autocomplete="off"></label>
      <div class="f-seg" role="group" aria-label="Show" style="--n:3;--i:${FILTERS.indexOf(filter)}"><i class="thumb" aria-hidden="true"></i>${[["all", "All"], ["eval", "Evaluation"], ["funded", "Funded"]].map(([v, l]) => `<button type="button" data-filter="${v}" aria-pressed="${v === filter}">${l} ${n[v]}</button>`).join("")}</div>
    </div>
    <div data-board-host></div>
    <div data-acc-list></div>
    ${done.length ? `<section class="panel folder closed-folder" data-folder="__done"><button type="button" class="fd-head" data-fold="__done" aria-expanded="false"><span class="fd-name">Closed <span class="f-tag">${done.length}</span></span>${icon("down", 'class="t-chev"')}</button>
      <div class="collapse"><div class="collapse-in"><div class="f-list">${metricsFor(done).map(({ a, m }) => folderRow(a, m, { line: a.breachedAt ? "Breached " + niceDate(a.breachedAt) : a.closedAt ? "Closed " + niceDate(a.closedAt) : STATUS[a.status].label, tone: "" }, { mark: true })).join("")}</div></div></div></section>` : ""}
  `;
  root.querySelector("[data-results]").onclick = () => shareResults();
  const list = root.querySelector("[data-acc-list]");
  const all = metricsFor(active).map((x) => ({ ...x, s: accountState(x.a, x.m) }));
  function draw() {
    const q = query.toLowerCase().trim();
    const shown = all.filter(({ a }) => {
      if (filter === "eval" && !isEval(a)) return false;
      if (filter === "funded" && !isFunded(a)) return false;
      if (!q) return true;
      const hay = [accountName(a), firmOf(a), a.firmName, a.planName, a.label, a.nickname, a.size ? shortSize(a.size) : "", phaseWord(a), accountTag(a)].join(" ").toLowerCase();
      return q.split(/\s+/).every((w) => hay.includes(w));
    });
    mountBoard(root.querySelector("[data-board-host]"),shown,app.hideMoney);
    const pinned = !q && filter === "all" ? all.filter(({ a }) => a.pinned) : [];
    const groups = new Map();
    for (const x of shown) {
      const k = firmOf(x.a);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(x);
    }
    const folders = [...groups.entries()]
      .map(([firm, rows]) => {
        rows.sort((x, y) => RANK[x.s.group] - RANK[y.s.group] || (y.a.size || 0) - (x.a.size || 0));
        const care = rows.filter((x) => x.s.group === "care").length;
        const pay = rows.filter((x) => x.s.group === "payout").length;
        const note = care ? `${care} to review` : pay ? `${pay} payout ready` : "On track";
        const tone = care ? "warn" : pay ? "pos" : "";
        const open = q ? true : !closedFolders.has(firm);
        return { firm, rows, note, tone, open, worst: care ? 0 : pay ? 1 : 2 };
      })
      .sort((x, y) => x.worst - y.worst || y.rows.length - x.rows.length);
    list.innerHTML = `
      ${pinned.length ? `<h2 class="f-h2">Pinned</h2><div class="pin-strip">${pinned.map(({ a, m, s }) => pinCard(a, m, s)).join("")}</div>` : ""}
      ${folders
        .map(
          (f) => `<section class="panel folder${f.open ? " open" : ""}" data-folder="${esc(f.firm)}"><button type="button" class="fd-head" data-fold="${esc(f.firm)}" aria-expanded="${f.open}"><span class="fd-name">${firmTile(f.rows[0].a, 26)}${esc(f.firm)} <span class="f-tag">${f.rows.length}</span></span><span class="fd-note ${f.tone}">${esc(f.note)}${icon("down", 'class="t-chev"')}</span></button>
        <div class="collapse"><div class="collapse-in"><div class="f-list">${f.rows
          .map(({ a, m, s }) => `<div class="acc-item${openRow === a.id ? " open" : ""}" data-item="${esc(a.id)}">${folderRow(a, m, s, { button: true, open: openRow === a.id })}<div class="collapse"><div class="collapse-in">${rowDetail(a, m, s)}</div></div></div>`)
          .join("")}</div></div></div></section>`,
        )
        .join("")}
      ${!folders.length ? (q ? `<div class="f-empty">No accounts match. Try a firm name like Lucid, or a size like 50K.</div>` : all.length ? `<div class="f-empty">No ${filter === "eval" ? "evaluation" : "funded"} accounts right now</div>` : `<div class="panel empty"><h3>No accounts yet</h3><p class="muted">Add one, or let the extension set them up from your trades.</p><a class="btn primary" href="#accounts/new">Add an account</a></div>`) : ""}`;
  }
  draw();
  root.querySelector("[data-q]").addEventListener("input", (e) => {
    query = e.target.value;
    draw();
  });
  root.onclick = (e) => {
    const f = e.target.closest("[data-filter]")?.dataset.filter;
    if (f) {
      filter = f;
      const seg = e.target.closest(".f-seg");
      seg.style.setProperty("--i", FILTERS.indexOf(f));
      seg.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === f)));
      return draw();
    }
    const fold = e.target.closest("[data-fold]");
    if (fold) {
      const box = fold.closest("[data-folder]");
      const open = !box.classList.contains("open");
      box.classList.toggle("open", open);
      fold.setAttribute("aria-expanded", String(open));
      if (!query.trim()) open ? closedFolders.delete(fold.dataset.fold) : closedFolders.add(fold.dataset.fold);
      return;
    }
    const row = e.target.closest("[data-row]");
    if (row) {
      const id = row.dataset.row;
      openRow = openRow === id ? null : id;
      root.querySelectorAll("[data-item]").forEach((it) => {
        const on = it.dataset.item === openRow;
        it.classList.toggle("open", on);
        it.querySelector("[data-row]")?.setAttribute("aria-expanded", String(on));
      });
      return;
    }
    const edit = e.target.closest("[data-edit-account]")?.dataset.editAccount;
    if(edit) return openAccountSheet(accountById(edit), () => { location.hash="#account/"+edit; });
    const log = e.target.closest("[data-log]")?.dataset.log;
    if (log != null) return openTradeSheet(null, { account: log });
    const pay = e.target.closest("[data-payout]")?.dataset.payout;
    if (pay) return openTxnSheet(accountById(pay), null, "Payout");
  };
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
  const allTrades = app.allTrades.filter((t) => t.account === a.label).sort((x, y) => (y.date + (y.entryTime || "")).localeCompare(x.date + (x.entryTime || "")));
  const from = phaseStart(a);
  const earlier = from ? allTrades.filter(t=>!t._bt && t.date < from).length : 0;
  const cash = cashSummary(app.txns, [a]);
  const rg = accountRings(a, m);
  const ringItems = [];
  if (m.roomPct != null) ringItems.push({ label: "Drawdown", v: m.roomPct, tone: roomTone(m.roomPct), text: money(Math.max(0, m.room)), note: `${labelDd(r.ddType)} ${usd0(r.dd)}. Floor ${usd0(m.floor)}${r.lockFloor ? `, stops trailing at ${usd0(r.lockFloor)}` : ""}.` });
  if (m.dll) ringItems.push({ label: "Daily", v: Math.max(0, m.dllRoom / m.dll), tone: m.dllRoom / m.dll < 0.3 ? "neg" : "pos", text: money(Math.max(0, m.dllRoom)), note: `Daily loss limit ${usd0(m.dll)}.` });
  if (rg.target != null) ringItems.push({ label: "Target", v: rg.target, tone: "blue", text: Math.round(rg.target * 100) + "%", note: `${usd0(Math.max(0, m.pnl))} of ${usd0(m.target)}${m.minDays ? `, ${m.tradingDays} of ${m.minDays} days` : ""}.` });
  if (rg.payout != null && m.minDays) ringItems.push({ label: "Payout", v: rg.payout, tone: "teal", text: Math.round(rg.payout * 100) + "%", note: `${m.winDays ?? m.tradingDays} of ${m.minDays || 0} days${r.minPayout ? `, min payout ${usd0(r.minPayout)}` : ""}.` });
  if (m.consistencyLimit) ringItems.push({ label: "Consistency", v: m.consistency == null ? 0 : Math.min(1, m.consistency / m.consistencyLimit), tone: m.consistencyOk ? "pos" : "neg", text: m.consistency == null ? "—" : Math.round(m.consistency) + "%", note: `Best day as a share of ${m.phase!=='funded'||r.consistencyWindow==='phase'?'phase':'cycle'} profit. Limit ${m.consistencyLimit}%.` });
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
    <div class="row"><a class="back" href="#accounts">${icon("back", 'style="width:18px;height:18px"')} Accounts</a><button class="link" data-results>Share results</button></div>
    <div class="topbar acc-top"><button type="button" class="mark-btn" data-mark aria-label="Change icon">${accMark(a, 52)}<span class="mark-edit">${icon("edit")}</span></button><div class="grow">${nameParts(a).firm ? `<div class="acc-firm">${esc(nameParts(a).firm)}</div>` : ""}<h1 class="wraps">${esc(nameParts(a).name)}</h1><div class="sub"><span class="pill s-${a.status}">${STATUS[a.status].label}</span></div></div>
      <button class="icon-btn${a.pinned ? " on" : ""}" data-pin aria-pressed="${!!a.pinned}" aria-label="${a.pinned ? "Unpin" : "Pin"}">${icon("pin")}</button>
      <button class="icon-btn" data-edit aria-label="Edit">${icon("edit")}</button></div>
    ${banner}
    <div class="acc-head"><div><div class="label">${a.size ? "Balance" : "Net"}</div><div class="ah-v num">${a.size ? money(m.balance) : `<span class="${cls(m.pnl)}">${money(m.pnl, { sign: true })}</span>`}</div></div>
      <div class="end"><div class="label">Today</div><div class="num ${cls(m.todayPnl)}" style="font-weight:650;font-size:19px">${money(m.todayPnl, { sign: true })}</div></div></div>
    ${next || more.length ? `<div class="row" style="gap:8px;margin-top:10px">${next ? `<button class="btn small ${next[0] === "breached" ? "danger" : "primary"}" data-status="${next[0]}">${esc(next[1])}</button>` : ""}${more.length ? `<button class="icon-btn" data-more-status aria-label="More">${icon("more")}</button>` : ""}</div>` : ""}
    ${(() => {
      if (!smartConfig(app.settings).size || !ACTIVE.has(a.status)) return "";
      const z = sizeLimit(a, m, app.trades.filter((t) => t.account === a.label), app.trades);
      if (!z) return "";
      const why = `One full stop is about ${money(z.risk)} a contract, from your ${z.from === "stops" ? "logged stops" : "usual losses"} on ${z.instrument}. Today's room is ${money(z.budget)}${z.capped ? `, and the firm allows ${z.cap}` : ""}.`;
      return `<div class="size-line"><b>${z.n ? `Up to ${z.n} ${esc(z.instrument)} today` : "No room left today"}</b>${info(why)}</div>`;
    })()}
    ${a.firm!=="personal" && a.firm!=="paper" ? `<div class="rule-head"><div><h2>Account rules</h2><small>${esc([a.planName,a.size?shortSize(a.size):"",a.label.split("|").at(-1).trim()].filter(Boolean).join(" · "))}</small></div><button class="link" data-edit-rules>Edit rules</button></div>
    ${ruleSummary(a,{activeRules:r,hideMoney:app.hideMoney})}`:""}
    ${earlier ? `<p class="form-note rule-period">This balance starts ${esc(niceDate(from))}. ${earlier} earlier ${earlier===1?"trade is":"trades are"} outside this period. <button class="link" data-check-dates>Check dates</button></p>` : ""}
    ${captureBanner()}
    ${guardPanel(a,m,app.hideMoney)}
    ${cycleJournal(a,m,txns,app.hideMoney,app.trades)}
    ${!app.hideMoney && m.history.length>1 && (m.floor==null || ["personal","paper"].includes(a.firm) || a.status==="pending") ? `<div class="card chart-card"><div class="chart-box"><canvas data-chart></canvas></div></div>` : ""}
    ${accountSources(a)}
    ${ringItems.length ? `<div class="ring-row">${ringItems.map((x) => `<div class="rr">${rings([{ v: x.v, tone: x.tone }], 64)}<b class="num">${esc(x.text)}</b><span>${esc(x.label)}${info(x.note)}</span></div>`).join("")}</div>` : ""}
    <details class="fold"><summary><span>Money</span><span class="num">In ${money(cash.received)} · Out ${money(cash.spent)} · <b class="${cls(cash.net)}">${money(cash.net, { sign: true })}</b></span></summary>
      <div class="row" style="gap:8px;margin:4px 2px 10px"><button class="btn small" data-add-txn="Payout">Add payout</button><button class="btn small" data-add-txn="Reset fee">Add fee</button></div>
      ${txns.length ? `<div class="list">${txns
        .map((t) => `<button class="item" data-txn="${esc(t.id)}"><div class="grow"><div class="title">${esc(t.type)}${t.pending ? ` <span class="pill">Requested</span>` : ""}</div><div class="meta">${esc(niceDate(t.date))}</div></div><div class="end num ${INCOME.has(t.type) ? "pos" : ""}">${INCOME.has(t.type) ? "+" : "−"}${money(t.amount)}</div></button>`)
        .join("")}</div>` : ""}
    </details>
    <details class="fold"><summary><span>Details</span></summary>
      <div class="card"><dl class="kv">
        <dt>Account ID</dt><dd>${esc(a.label)}</dd>${a.platform ? `<dt>Platform</dt><dd>${esc(a.platform)}</dd>` : ""}
        <dt>Price paid</dt><dd>${a.cost != null ? usd0(a.cost) : "—"}${a.fundedBy ? ` · ${esc(a.fundedBy)}` : ""}</dd>
        ${dates.map(([k, d]) => `<dt>${esc(k)}</dt><dd>${esc(niceDate(d))}</dd>`).join("")}${lifeDays != null ? `<dt>Duration</dt><dd>${lifeDays} days</dd>` : ""}
      </dl></div>
      ${a.notes ? `<div class="card" style="white-space:pre-wrap">${esc(a.notes)}</div>` : ""}
    </details>
    <div class="h-head"><h2>Trades</h2><span class="row" style="gap:14px">${allTrades.length ? `<button class="link" data-move>Move trades</button>` : ""}${allTrades.length > 5 ? `<button class="link" data-all-trades>All ${allTrades.length}</button>` : ""}</span></div>
    ${allTrades.length ? `<div class="list" data-trade-list>${allTrades.slice(0, 5).map(tradeRow).join("")}</div>` : `<div class="empty"><p>No trades yet</p></div>`}
  `;
  bindGuard(root,m);
  const chart=root.querySelector("[data-chart]");
  if(chart) lineChart(chart,m.history.map(d=>d.date),m.history.map(d=>d.balance),null);
  root.onclick = async (e) => {
    if (e.target.closest("[data-results]")) shareResults({ account: a.label, backtest: a.firm === "paper" });
    if (e.target.closest("[data-edit],[data-edit-rules]")) openAccountSheet(a, () => {});
    if (e.target.closest("[data-check-dates]")) {
      const editor=openAccountSheet(a,()=>{});
      const field=editor.querySelector("#ac-"+({funded:"fundedAt",live:"liveAt"}[m.phase] || "activatedAt"));
      field?.focus();
      field?.scrollIntoView({block:"center"});
    }
    if (e.target.closest("[data-mark]")) openMarkSheet(a);
    if (e.target.closest("[data-pin]")) {
      await saveRecords([{ ...a, pinned: !a.pinned }]);
      toast(a.pinned ? "Unpinned" : "Pinned to Accounts");
    }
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
    const approval=e.target.closest("[data-approval]")?.dataset.approval;
    if(approval){
      const request=txns.find(t=>t.id===approval && t.pending && t.type==="Payout");
      if(request)openTxnSheet(a,{...request,pending:false,requestedAt:request.date,date:isoDate()});
      return;
    }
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


const labelDd = (t) => ({ eod: "End of day trailing", intraday: "Intraday trailing", static: "Static" })[t] || "Trailing";
const meter = (label, value, frac, tone, note = "") =>
  `<div class="meter"><div class="row between"><span>${esc(label)}</span><span class="num muted">${esc(value)}</span></div><div class="bar ${tone}"><i style="width:${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%"></i></div>${note ? `<div class="tiny faint">${esc(note)}</div>` : ""}</div>`;

// Splits trades that were logged under one label (like the old "Prop") into the right accounts by date.
function openMoveSheet(a, trades) {
  const dates = trades.map((t) => t.date).sort();
  const others = app.accounts.filter((x) => x.id !== a.id);
  const body = document.createElement("form");
  body.className="account-move";
  body.innerHTML = `
    <p class="form-note" style="margin-top:14px">Choose a destination for trades from ${esc(accountName(a))}. The original account, fees and payouts stay in place.</p>
    <div class="form-group">
      <div class="field"><label for="mv-to">Move to</label><select id="mv-to" name="to"><option value="">Choose account</option>${others.map((x) => `<option value="${esc(x.id)}">${esc(accountName(x))} · ${esc(x.label)}</option>`).join("")}</select></div>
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
      if (!to || !list.length) {
        body.querySelector("[data-count]").textContent=to?"No trades match this selection.":"Choose the destination account.";
        if(!to)body.elements.to.focus();
        return false;
      }
      await saveTrades(list.map((t) => ({ ...t, account: to.label })));
      toast(`${list.length} trades moved to ${accountName(to)}`);
    },
  });
}

export { shortSize };
