// Pieces shared by Home, Accounts and the account page: rings, account cards and rows, warning pills.
import { app } from "../store.js";
import { accountMetrics, accountName, payoutProgress, ruleWarnings, ACTIVE, STATUS, shortSize } from "../model.js";
import { esc, money, cls, rings, icon } from "../ui.js";
import { accountTag, accountState, firmOf, phaseWord, shortName } from "../status.js";
import { markFor, firmMark, firmKey, markTile } from "../marks.js";
export { accountTag, accountState, firmOf, phaseWord, shortName };

export const roomTone = (p) => (p == null ? "pos" : p >= 0.5 ? "pos" : p >= 0.25 ? "warn" : "neg");

// Outer ring: drawdown room. Middle: progress to target (evaluations). Inner: progress to payout (funded).
export function accountRings(a, m) {
  const target = m.phase === "eval" && m.target ? Math.min(1, Math.max(0, m.targetPct)) : null;
  const payout = payoutProgress(m);
  return {
    list: [
      { v: m.roomPct, tone: roomTone(m.roomPct) },
      { v: target, tone: "blue" },
      { v: payout, tone: "teal" },
    ],
    room: m.roomPct,
    target,
    payout,
  };
}

const ORDER = { funded: 0, live: 1, eval: 2, passed: 3, pending: 4, breached: 5, closed: 6 };
export const sortAccounts = (rows) => [...rows].sort((x, y) => (ORDER[x.a.status] ?? 9) - (ORDER[y.a.status] ?? 9));

export const statusDot = (s) => `<i class="sdot s-${s}" title="${esc(STATUS[s]?.label || s)}"></i>`;
const pctText = (v) => Math.round(v * 100) + "%";

// A swipeable card: rings beside the balance, three short legends under them.
export function ringCard(a, m) {
  const r = accountRings(a, m);
  const legend = [
    r.room != null ? `<span class="lg ${roomTone(r.room)}">Room ${money(m.room)}</span>` : "",
    r.target != null ? `<span class="lg blue">Target ${pctText(r.target)}</span>` : "",
    r.payout != null ? `<span class="lg teal">Payout ${pctText(r.payout)}</span>` : "",
  ].join("");
  return `<a class="ring-card" href="#account/${esc(a.id)}">
    <div class="rc-top">${rings(r.list, 76)}
      <div class="rc-main"><div class="rc-name wraps">${statusDot(a.status)}${esc(accountName(a))}</div>
        <div class="rc-bal num">${a.size ? money(m.balance) : `<span class="${cls(m.pnl)}">${money(m.pnl, { sign: true })}</span>`}</div>
        <div class="rc-today num ${cls(m.todayPnl)}">${m.todayPnl ? money(m.todayPnl, { sign: true }) + " today" : "Flat today"}</div></div></div>
    ${legend ? `<div class="rc-legend">${legend}</div>` : ""}
  </a>`;
}

// One row per account: drawdown ring, short name, status dot, balance, today.
export function accountRow(a, m) {
  const r = accountRings(a, m);
  return `<a class="acc-row" href="#account/${esc(a.id)}">
    ${rings([{ v: r.room, tone: roomTone(r.room) }, { v: r.target ?? r.payout, tone: r.target != null ? "blue" : "teal" }], 40)}
    <span class="ar-name"><b class="wraps">${esc(accountName(a))}</b><span>${statusDot(a.status)}${esc(STATUS[a.status].short)}${r.target != null ? ` · ${pctText(r.target)}` : r.payout != null ? ` · payout ${pctText(r.payout)}` : ""}</span></span>
    <span class="ar-money num"><b>${a.size ? money(m.balance) : money(m.pnl, { sign: true })}</b><span class="${cls(m.todayPnl)}">${m.todayPnl ? money(m.todayPnl, { sign: true }) : "—"}</span></span>
  </a>`;
}

export const metricsFor = (accounts) => accounts.map((a) => ({ a, m: accountMetrics(a, app.trades, app.txns) }));

// Up to three one-line pills: rule warnings first, then small jobs.
export function attentionPills(metrics, chores = [], max = 3) {
  const items = [];
  for (const { a, m } of metrics) {
    if (!ACTIVE.has(a.status)) continue;
    for (const w of ruleWarnings(a, m)) items.push({ level: w.level, tone: w.level >= 2 ? "neg" : "warn", text: `${shortName(a)} · ${w.text}`, href: `#account/${esc(a.id)}` });
    for (const h of m.hints) if (h.kind === "passed" || h.kind === "payout") items.push({ level: 1, tone: "pos", text: `${shortName(a)} · ${h.kind === "passed" ? "target reached" : "payout ready"}`, href: `#account/${esc(a.id)}` });
  }
  items.sort((x, y) => y.level - x.level);
  const all = [...items, ...chores].slice(0, max);
  if (!all.length) return "";
  return `<div class="pills">${all.map((p) => `<a class="pill-line ${p.tone || ""}" href="${p.href}"><i></i><span class="wraps">${esc(p.text)}</span></a>`).join("")}</div>`;
}



// ---- Frost: one status per account, three rings everywhere, rows built for 30+ accounts ----

// Outer: drawdown room. Middle: profit target (evaluation) or payout threshold (funded). Inner: payout progress.
export function frostRings(a, m, size = 40) {
  const funded = m.phase === "funded";
  const mid = funded
    ? !m.rules?.reviewPayout && m.rules?.minPayout ? Math.max(0, m.cyclePnl) / (m.guard?.target || Number(m.rules.minPayout)) : null
    : m.target ? Math.max(0, m.targetPct) : null;
  return rings([
    { v: m.roomPct, tone: m.roomPct != null && m.roomPct < 0.25 ? "neg" : m.roomPct != null && m.roomPct < 0.5 ? "warn" : "pos" },
    { v: mid, tone: "blue" },
    { v: funded ? payoutProgress(m) : null, tone: "teal" },
  ], size);
}

// The account's icon (its own, else its firm's). firmTile: the firm's icon, for folder heads.
export const accMark = (a, size = 22, label = "") => markTile(markFor(a, app.logos), size, label);
export const firmTile = (a, size = 26) => markTile(firmMark(firmKey(a), app.logos), size);
const ownMark = (a) => !!app.logos.find((r) => r.id === "logo_acc_" + a.id) || !!a.mark;

export const balanceText = (a, m) => (a.size ? money(m.balance) : money(m.pnl, { sign: true }));

// The looks show drawdown room as one line that fills from the floor up, with the amount beside it.
const level = (m) => {
  const v = m.roomPct == null ? null : Math.max(0, Math.min(1, m.roomPct));
  return v == null ? "" : `<span class="lvl${v < 0.25 ? " low" : ""}" aria-hidden="true"><i style="height:${Math.round(v * 100)}%"></i></span>`;
};
const roomLeft = (m) => (m.room == null ? "" : `<span class="room num">${money(Math.max(0, m.room))}<small>left</small></span>`);

// Home row: rings, name and number, one status line.
export function stateRow(a, m, s = accountState(a, m)) {
  return `<a class="f-row" href="#account/${esc(a.id)}">${frostRings(a, m, 40)}${level(m)}
    <span class="f-main"><span class="f-title wraps">${accMark(a, 18)}${esc(shortName(a))} <span class="f-tag">${esc(accountTag(a))}</span></span><span class="f-line ${s.tone}">${esc(s.line)}</span></span>
    ${roomLeft(m)}${icon("chev", 'class="f-chev"')}</a>`;
}

// Accounts row: size, number and phase, status line, balance on the right.
export function folderRow(a, m, s = accountState(a, m), { button = false, open = false, mark = false } = {}) {
  const size = [a.nickname, a.size ? shortSize(a.size) : "", a.planName].filter(Boolean).join(" · ") || shortName(a);
  const tag = button ? `button type="button" class="f-row" data-row="${esc(a.id)}" aria-expanded="${open}"` : `a class="f-row" href="#account/${esc(a.id)}"`;
  return `<${tag}>${frostRings(a, m, 40)}${level(m)}
    <span class="f-main"><span class="f-title wraps">${mark || ownMark(a) ? accMark(a, 18) : ""}${esc(size)} <span class="f-tag">${esc([accountTag(a), phaseWord(a)].filter(Boolean).join(", "))}</span></span><span class="f-line ${s.tone}">${esc(s.line)}</span></span>
    <span class="f-bal num">${balanceText(a, m)}</span></${button ? "button" : "a"}>`;
}

// Pinned card: big rings, name, number and balance, status line.
export function pinCard(a, m, s = accountState(a, m)) {
  return `<a class="pin-card" href="#account/${esc(a.id)}">${frostRings(a, m, 68)}${level(m)}
    <span class="f-main"><span class="f-title wraps">${accMark(a, 18)}${esc(shortName(a))}</span><span class="f-sub">${esc([accountTag(a), balanceText(a, m)].filter(Boolean).join(", "))}</span><span class="f-line ${s.tone}">${esc(s.line)}</span></span></a>`;
}
