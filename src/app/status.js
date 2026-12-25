// One status per account (need care, payout ready, on track) and the bits that tell accounts apart. No DOM, no store.
import { ruleWarnings } from "./model.js";
import { money, cls } from "./ui.js";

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
  if (m.phase === "funded") {
    if (m.minDays && m.winDays != null && m.winDays < m.minDays) return { group: "ok", line: `Payout in ${m.minDays - m.winDays} days`, tone: "" };
    if (m.rules?.minPayout && m.cyclePnl < Number(m.rules.minPayout)) return { group: "ok", line: `${money(Number(m.rules.minPayout) - m.cyclePnl)} to payout`, tone: "" };
  }
  if (!m.trades) return { group: "ok", line: "No trades yet", tone: "" };
  return { group: "ok", line: m.todayPnl ? `${money(m.todayPnl, { sign: true })} today` : "Flat today", tone: m.todayPnl ? cls(m.todayPnl) : "" };
}

export const firmOf = (a) => (a.firm === "personal" || a.firm === "paper" ? a.firmName || "Personal" : (a.firmName || "Other").split(" ")[0]);
export const phaseWord = (a) => ({ pending: "not started", eval: "evaluation", passed: "passed", funded: "funded", live: "live", breached: "breached", closed: "closed" })[a.status] || a.status;
