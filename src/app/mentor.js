import { countsAsTrade, rMultipleOf } from "../trade.js";
import { POINT_VALUE } from "../constants.js";

export const choices = {
  focus: ["My focus", { growth: "Build habits", risk: "Protect buffer", days: "Winning days", payout: "Payout prep", reward: "Review R" }],
  tone: ["Coach me with", { warm: "Encouragement", direct: "Just the facts", curious: "Questions" }],
};
export function preferences(saved = {}) {
  return Object.fromEntries(Object.entries(choices).map(([key, [, options]]) =>
    [key, Object.hasOwn(options, saved?.[key]) ? saved[key] : Object.keys(options)[0]]));
}

export const prompts = {
  growth: "How am I changing?", risk: "Check my buffer", days: "Count winning days",
  payout: "Review payout progress", reward: "Show my average R",
};

const money = n => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const average = values => values.reduce((sum, n) => sum + n, 0) / values.length;

export function profile(trades) {
  const days = new Map(), multiples = [], losses = [];
  let count = 0;
  for (const t of trades) {
    if (!countsAsTrade(t) || !t.date || t._bt) continue;
    count++;
    days.set(t.date, (days.get(t.date) || 0) + 1);
    if (t.netPnl == null || t.netPnl === "" || !Number.isFinite(+t.netPnl)) continue;
    const r = rMultipleOf(t);
    if (Number.isFinite(r) && Object.hasOwn(POINT_VALUE, t.instrument)) multiples.push(r);
    if (+t.netPnl < 0) losses.push(-t.netPnl);
  }
  const frequency = [...days.keys()].sort().map(d => days.get(d));
  return { count, multiples, losses, frequency };
}

export function mentorSummary(p, m) {
  const {frequency, multiples, losses} = p;
  const mean = values => values.length ? Number(average(values).toFixed(2)) : undefined;
  const funded = m?.phase === "funded" && !m.missingPnl;
  return {
    trades:p.count, sessions:frequency.length,
    lastFiveTradesPerSession:frequency.length >= 5 ? mean(frequency.slice(-5)) : undefined,
    priorFiveTradesPerSession:frequency.length >= 10 ? mean(frequency.slice(-10,-5)) : undefined,
    tradesWithR:multiples.length, meanR:mean(multiples),
    losingTrades:losses.length, meanLossUSD:mean(losses),
    estimatedFloorRoomUSD:m?.missingPnl ? undefined : m?.room,
    recordedWinningDays:funded && m.minDays ? m.winDays : undefined,
    requiredWinningDays:funded ? m.minDays : undefined,
    cycleNetUSD:funded ? m.cyclePnl : undefined,
  };
}

export function topicFor(text) {
  const q = text.toLowerCase();
  if (/buffer|drawdown|floor|risk|loss limit/.test(q)) return "risk";
  if (/winning day|win days|qualif/.test(q)) return "days";
  if (/pay.?out|withdraw/.test(q)) return "payout";
  if (/\br\b|\brr\b|multiple|reward/.test(q)) return "reward";
  if (/chang|habit|progress|improv|frequency|overtrad|growth|doing/.test(q)) return "growth";
  return null;
}

export function reply(topic, p, m, tone) {
  const { count, frequency, multiples, losses } = p;
  const n = frequency.length;
  const say = (fact, warm, question) => tone === "warm" ? warm + " " + fact :
    tone === "curious" ? fact + " " + question : fact;
  if (topic === "growth") {
    if (!n) return "Let’s start small. After your first logged session, we can look at your trading rhythm together.";
    if (n < 10) return say(`I see ${count} trade${count === 1 ? "" : "s"} across ${n} logged session${n === 1 ? "" : "s"}. At 10 sessions I can compare two groups of five.`,
      "You’re building a record we can learn from.", "What would you like to repeat next session?");
    const recent = average(frequency.slice(-5)), previous = average(frequency.slice(-10,-5));
    const rhythm = recent === previous
      ? `Your pace held steady at ${recent.toFixed(1)} trades per session across both groups of five.`
      : `You averaged ${recent.toFixed(1)} trades per session over the last five logged sessions, compared with ${previous.toFixed(1)} in the five before.`;
    return say(rhythm,
      "We’ve got enough history to compare your rhythm.", "How did that pace feel against your plan?");
  }
  if (topic === "reward") {
    if (!multiples.length) return "I need a trade with entry, stop, size and net P&L to calculate R. Leave the stop blank if you don’t know it.";
    return say(`Your average result was ${average(multiples).toFixed(2)}R across ${multiples.length} of ${count} trades with usable risk data.`,
      "Thanks for recording your risk.", "Were those stops part of your original plan?");
  }
  if (!topic) return "I can help with trading rhythm, R, winning days, payout progress and drawdown. Pick a question below.";
  if (!m) return "Choose one account so I can check its rules separately.";
  if (m.missingPnl) return "Some results are missing. Let’s fill in the missing P&L before checking this account.";
  if (topic === "risk") {
    if (m.room == null) return "I can’t see a drawdown floor. Check the account’s drawdown settings first.";
    const room = m.room <= 0 ? "Your recorded balance is at or below the estimated floor." :
      `Your recorded balance is ${money(m.room)} above the estimated floor.`;
    const history = losses.length ? ` Your ${losses.length} recorded losing trade${losses.length === 1 ? "" : "s"} averaged ${money(average(losses))} in losses.` : "";
    return say(room + history + " Check live equity and limits with the firm.", "Let’s check your breathing room.", "What cushion did you plan to keep?");
  }
  if (m.phase !== "funded") return m.target ? `Your recorded stage P&L is ${money(m.pnl)} against a ${money(m.target)} target. We can review payout rules in the funded stage.` : "Check the account stage. I need a funded account for this review.";
  const days = m.minDays ? `${m.winDays} of ${m.minDays} winning days recorded this cycle${m.rules.winningDayMin ? " at " + money(+m.rules.winningDayMin) + " or more" : ""}.` : "I don’t see a winning-day requirement in these settings.";
  return say((topic === "payout" ? `Recorded cycle P&L is ${money(m.cyclePnl)}. ` : "") + days + " Confirm eligibility with the firm.",
    "Let’s take it one check at a time.", "Which rule would you like to double-check?");
}
