import { consistencyRoom, missingData } from "./briefing.js";
import { tradingToday } from "./market.js";
// Which rule alerts an account would raise, and quiet hours. No DOM, no store.
import { ACTIVE } from "./model.js";
import { money } from "./ui.js";
import { shortName, accountTag } from "./status.js";

export const ALERT_DEFAULTS = {
  dll: { on: true, amount: 200 },
  room: { on: true, pct: 25 },
  consistency: { on: true, pct: 35 },
  briefing: { on: false, time: "07:00" },
  quality: { on: false },
  payout: { on: true },
  passed: { on: true },
  quiet: { on: true, from: "23:00", to: "07:00" },
};
const who = (a) => [shortName(a), accountTag(a)].filter(Boolean).join(" ");

// The alerts one account would raise now. breach: a rule is already broken, which quiet hours never hide.
export function alertsFor(a, m, cfg = ALERT_DEFAULTS, today = tradingToday()) {
  const out = [];
  if (!ACTIVE.has(a.status) || a.status === "pending") return out;
  if (cfg.dll.on && m.dll && (m.dailyHit || m.todayPnl < 0) && m.dllRoom <= cfg.dll.amount)
    out.push({ kind: "dll", breach: !m.rules?.softDaily && m.dllRoom <= 0, title: m.dllRoom <= 0 ? `${who(a)}: daily loss limit hit` : `${who(a)}: ${money(m.dllRoom)} left today`, body: m.dllRoom <= 0 ? "Stop trading this account for today." : "You're close to the daily loss limit." });
  if(cfg.room.on && m.floorHit===today && m.room>0)
    out.push({kind:"room",breach:true,title:who(a)+" · Floor touched today",body:"The balance recovered. Check the drawdown event with your firm."});
  else if (cfg.room.on && (m.tradingDays || m.trades) && m.roomPct != null && m.roomPct * 100 <= cfg.room.pct)
    out.push({ kind: "room", breach: m.room <= 0, title: m.room <= 0 ? `${who(a)}: at the drawdown floor` : `${who(a)}: ${money(m.room)} drawdown room left`, body: m.room <= 0 ? "The account is at its drawdown floor." : `That's ${Math.round(m.roomPct * 100)}% of the drawdown left.` });
  const gap=missingData(m);
  if(cfg.quality?.on && gap)
    out.push({kind:"quality",breach:false,title:who(a)+" · "+gap,body:"Compare the journal with your statement. Some checks are incomplete."});
  const limit=cfg.consistency.on && !m.missingPnl && !m.guard?.pending && consistencyRoom(m,today);
  if(limit?.raised || limit?.near)
    out.push({kind:limit.raised?"target-raised":"target-near",breach:false,
      title:who(a)+(limit.raised?" · Profit target increased":" · Near a target increase"),
      body:limit.raised?"Today's net raised the cycle target to "+money(m.guard.target)+". Check your payout plan.":
        "Today’s net threshold is "+money(limit.ceiling)+". More increases the payout target."});
  // Only for plans with a consistency rule, and never later than the firm's own cap.
  if (!limit?.near && !limit?.raised && cfg.consistency.on && m.phase === "funded" && m.consistencyLimit && m.consistency != null && m.tradingDays > 1 && m.consistency >= Math.min(cfg.consistency.pct, m.consistencyLimit))
    out.push({ kind: "consistency", breach: false, title: `${who(a)}: best day is ${Math.round(m.consistency)}% of profit`, body: `The firm's cap is ${m.consistencyLimit}% before a payout.` });
  if (cfg.payout.on && m.hints.some((h) => h.kind === "payout")) out.push({ kind: "payout", breach: false, title: `${who(a)}: payout checks met`, body: "Journal checks met. Confirm eligibility with your firm." });
  if (!m.missingPnl && cfg.passed.on && m.hints.some((h) => h.kind === "passed")) out.push({ kind: "passed", breach: false, title: `${who(a)}: evaluation passed`, body: "Profit target reached with the minimum days." });
  return out;
}

const mins = (hhmm) => {
  const [h, m] = String(hhmm || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
};
export function inQuietHours(cfg, at = new Date()) {
  if (!cfg.quiet.on) return false;
  const now = at.getHours() * 60 + at.getMinutes();
  const from = mins(cfg.quiet.from), to = mins(cfg.quiet.to);
  return from <= to ? now >= from && now < to : now >= from || now < to;
}

