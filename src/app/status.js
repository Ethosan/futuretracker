// One status per account (need care, payout ready, on track) and the bits that tell accounts apart. No DOM, no store.
import { ruleWarnings, payoutFigures } from "./model.js";
import { money, cls, niceDate } from "./ui.js";
import { addTradingDays, isTradingDay, tradingToday } from "./market.js";
import { isoDate } from "../format.js";

// Twin accounts are told apart by the last digits of their account number.
export function accountTag(a) {
  const runs = String(a.label || a.sourceLabel || "").match(/\d+/g);
  return runs ? "#" + runs.at(-1).slice(-4) : "";
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

// care: near the drawdown floor or the daily loss limit. payout: a payout looks ready. ok: everything else.
export function accountState(a, m) {
  if (a.status === "pending") return { group: "ok", line: "Not started", tone: "" };
  const w = ruleWarnings(a, m).find((x) => x.level >= 2);
  if (w) return { group: "care", line: cap(w.text), tone: "warn" };
  if (m.hints.some((h) => h.kind === "payout")) return { group: "payout", line: "Payout ready", tone: "pos" };
  if (m.hints.some((h) => h.kind === "passed")) return { group: "ok", line: "Target reached", tone: "pos" };
  if (m.phase === "eval" && m.target) {
    const left = m.target - m.pnl;
    if (left > 0) return { group: "ok", line: `${money(left)} to pass`, tone: "" };
    if (m.minDays && m.tradingDays < m.minDays) return { group: "ok", line: `${m.minDays - m.tradingDays} more days to pass`, tone: "" };
    return { group: "ok", line: "Target reached", tone: "pos" };
  }
  if (m.guard && !m.rules?.reviewPayout && !m.guard.ready) {
    const g=m.guard;
    const line=g.pending || g.exhausted || !g.remaining ? g.state : money(g.remaining)+" to payout target";
    return { group:"ok",line,tone:"" };
  }
  if (m.phase === "funded" && !m.rules?.reviewPayout) {
    if (m.minDays && m.winDays != null && m.winDays < m.minDays) return { group: "ok", line: `Payout in ${m.minDays - m.winDays} days`, tone: "" };
    if (m.rules?.minPayout && m.cyclePnl < Number(m.rules.minPayout)) return { group: "ok", line: `${money(Number(m.rules.minPayout) - m.cyclePnl)} to payout`, tone: "" };
  }
  if (!(m.tradingDays || m.trades)) return { group: "ok", line: "No trades yet", tone: "" };
  return { group: "ok", line: m.todayPnl ? `${money(m.todayPnl, { sign: true })} today` : "Flat today", tone: m.todayPnl ? cls(m.todayPnl) : "" };
}

export const firmOf = (a) => (a.firm === "personal" || a.firm === "paper" ? a.firmName || "Personal" : (a.firmName || "Other").split(" ")[0]);
export const phaseWord = (a) => ({ pending: "not started", eval: "evaluation", passed: "passed", funded: "funded", live: "live", breached: "breached", closed: "closed" })[a.status] || a.status;

export const shortName = (a) => a.nickname || [a.firmName?.split(" ")[0], a.size ? Math.round(a.size / 1000) + "K" : ""].filter(Boolean).join(" ") || a.label;

// ---- Payout estimates and check-in streaks ----

export const plusDays = (day, n) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// One payout estimate per account: when, how much after the split and cap, and whether it can be asked for now.
export function payoutPlan(a, m, today = tradingToday(), thisYear = new Date().getFullYear()) {
  const r = m.rules || {};
  const cut = (v) => payoutFigures(r, v).net;
  if (m.phase === "eval") {
    if (m.hints?.some((h) => h.kind === "passed") || a.status === "passed") return { ready: false, date: null, amount: null, when: "Passed. Payouts start once it's funded" };
    const left = m.target ? Math.max(0, m.target - m.pnl) : null;
    return { ready: false, date: null, amount: null, when: left ? `After you pass, ${money(left)} to go` : "After you pass" };
  }
  if (r.reviewPayout) return { ready: false, date: null, amount: null, when: "Verify payout terms with the firm" };
  if(m.guard && !m.guard.ready) return {ready:false,date:null,amount:null,when: m.guard.pending || m.guard.exhausted || !m.guard.remaining ? m.guard.state : money(m.guard.remaining)+" to payout target"};
  const s = accountState(a, m);
  if (s.group === "payout") return { ready: true, date: today, amount: cut(m.cyclePnl), when: "Ready now" };
  if (m.minDays && m.winDays != null && m.winDays < m.minDays) {
    const n = m.minDays - m.winDays;
    const date = addTradingDays(plusDays(today, 1), n - 1);
    return { ready: false, date, amount: m.cyclePnl > 0 ? cut(m.cyclePnl) : null, when: `${niceDate(date, { weekday: "short", day: "numeric", month: "short" }, thisYear)}, after ${n} more winning ${n === 1 ? "day" : "days"}` };
  }
  // The minimum payout is on the amount you request, so a plan that pays half your profit needs twice as much.
  const need = r.minPayout ? Number(r.minPayout) / payoutFigures(r, 1).pct : 0;
  if (need && m.cyclePnl < need) return { ready: false, date: null, amount: m.cyclePnl > 0 ? cut(m.cyclePnl) : null, when: `${money(need - m.cyclePnl)} more profit to go` };
  return { ready: false, date: null, amount: m.cyclePnl > 0 ? cut(m.cyclePnl) : null, when: m.cyclePnl > 0 ? "Check your firm's payout rules" : "No profit since the last payout yet" };
}


export const backDays = (day, n) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

// Trading days in a row with a check-in, counting back from a day (a missed day today doesn't break it yet).
export function checkinStreak(days, today) {
  const done = new Set(days.filter((d) => d.followed).map((d) => d.date));
  let n = 0;
  let d = today;
  if (!done.has(d)) d = backDays(d, 1);
  for (let i = 0; i < 400; i++, d = backDays(d, 1)) {
    if (!isTradingDay(d)) continue;
    if (!done.has(d)) break;
    n++;
  }
  return n;
}

