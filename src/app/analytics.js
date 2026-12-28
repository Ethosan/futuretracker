import { countsAsTrade } from "../trade.js";
// Filters and breakdowns for the Insights screen. Pure functions over normalized trades.
import { summarize } from "../stats.js";
import { momentIn, nyClock } from "./market.js";
import { splitList, isoDate } from "../format.js";
import { minutesBetween, rMultipleOf } from "../trade.js";
import { phaseOn, accountName, STATUS } from "./model.js";
import { signalsOf } from "./signals.js";

export const isGamble = (t) => t.gamble === "1" || t.gamble === "true" || t.gamble === true;

export const RANGES = [
  { id: "7", label: "7D" },
  { id: "30", label: "30D" },
  { id: "90", label: "90D" },
  { id: "ytd", label: "YTD" },
  { id: "365", label: "1Y" },
  { id: "all", label: "All" },
];

export function rangeBounds(range, today = new Date()) {
  const iso = isoDate;
  if (!range || range === "all") return [null, null];
  if (range === "ytd") return [today.getFullYear() + "-01-01", null];
  if (typeof range === "object") return [range.from || null, range.to || null];
  const d = new Date(today);
  d.setDate(d.getDate() - Number(range) + 1);
  return [iso(d), null];
}

// Adds account, firm and phase to each trade so filters and breakdowns can use them.
// habits: { spotted: Map(id → tags), decisions: Map(id → { tag: "yes" | "no" }), review: bool, on: bool }.
// A spotted tag counts once you approve it, or straight away when reviewing is off. One you dismiss never counts.
export function habitsOf(id, habits) {
  if (!habits?.on) return { tags: [], pending: [] };
  const spotted = habits.spotted?.get(id) || [];
  const d = habits.decisions?.get(id) || {};
  const tags = spotted.filter((k) => d[k] === "yes" || (!habits.review && d[k] !== "no"));
  const pending = habits.review ? spotted.filter((k) => !d[k]) : [];
  return { tags, pending };
}

export function enrich(trades, accounts, days = [], habits = null) {
  const byLabel = new Map(accounts.map((a) => [a.label, a]));
  const byDay = new Map(days.map((d) => [d.date, d]));
  return trades.map((t) => {
    const a = byLabel.get(t.account || "Live") || null;
    const h = habitsOf(t.id, habits);
    return { ...t, _acc: a, _phase: a ? phaseOn(a, t.date) : "none", _firm: a?.firmName || a?.firm || "No firm", _dayGrade: byDay.get(t.date)?.grade || "", _checkin: byDay.get(t.date)?.followed || "", _mood: byDay.get(t.date)?.mood || "", _habits: h.tags, _habitsPending: h.pending, _bt: isBacktest(t, a) };
  });
}

// A trade is a backtest when you marked it as one, or when it sits on a paper or sim account.
export const isBacktest = (t, a = t._acc) => t.backtest === true || t.backtest === "1" || t.backtest === "TRUE" || a?.firm === "paper";

export function applyFilters(trades, f) {
  const [from, to] = rangeBounds(f.range);
  return trades.filter((t) => {
    if (from && t.date < from) return false;
    if (to && t.date > to) return false;
    if (f.accounts?.length && !f.accounts.includes(t._acc?.id || "none")) return false;
    if (f.firms?.length && !f.firms.includes(t._acc?.firm || "none")) return false;
    if (f.phases?.length && !f.phases.includes(t._phase)) return false;
    if (f.instruments?.length && !f.instruments.includes(t.instrument)) return false;
    if (f.gamble === "exclude" && isGamble(t)) return false;
    if (f.gamble === "only" && !isGamble(t)) return false;
    if (f.statuses?.length && !f.statuses.includes(t._acc?.status || "none")) return false;
    return true;
  });
}

export function activeFilterCount(f) {
  return (
    (f.range && f.range !== "all" ? 1 : 0) +
    (f.accounts?.length ? 1 : 0) +
    (f.firms?.length ? 1 : 0) +
    (f.phases?.length ? 1 : 0) +
    (f.instruments?.length ? 1 : 0) +
    (f.statuses?.length ? 1 : 0) +
    (f.gamble && f.gamble !== "include" ? 1 : 0)
  );
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourOf = (t) => (t.entryTime || t.exitTime || "").slice(0, 2);
const HOLD = [
  [0, 2, "Under 2m"],
  [2, 5, "2 to 5m"],
  [5, 15, "5 to 15m"],
  [15, 60, "15 to 60m"],
  [60, 240, "1 to 4h"],
  [240, 1e9, "Over 4h"],
];

// Each dimension returns one or more bucket keys for a trade, plus an optional sort order.
export const DIMENSIONS = [
  { id: "hour", label: "Time of day", keys: (t) => (hourOf(t) ? [hourOf(t) + ":00"] : []), sort: "key" },
  { id: "weekday", label: "Weekday", keys: (t) => (t.date ? [WEEKDAYS[new Date(t.date + "T12:00").getDay()]] : []), order: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] },
  { id: "session", label: "Session", keys: (t) => [t.session || "Not set"], order: ["Asia", "London", "NY AM", "NY PM", "Overnight", "Not set"] },
  { id: "location", label: "Location", keys: (t) => [t.location || "Not set"] },
  { id: "condition", label: "Conditions", keys: (t) => [t.marketCondition || "Not set"] },
  { id: "confidence", label: "Confidence", keys: (t) => [t.conf ? String(t.conf) + " / 5" : "Not set"], sort: "key" },
  { id: "emotion", label: "Emotion", keys: (t) => [normEmotion(t.emo)] },
  { id: "strategy", label: "Setup", keys: (t) => (splitList(t.strat).length ? splitList(t.strat) : ["Not set"]) },
  { id: "signal", label: "Signal", keys: (t) => (signalsOf(t).length ? signalsOf(t) : ["No signal"]) },
  { id: "mistake", label: "Mistakes", keys: (t) => {
      const m = splitList(t.mistake).filter((x) => x !== "None");
      return m.length ? m : ["No mistake"];
    } },
  { id: "instrument", label: "Instrument", keys: (t) => [t.instrument || "Not set"] },
  { id: "direction", label: "Long or short", keys: (t) => [t.dir || "Not set"] },
  { id: "account", label: "Account", keys: (t) => [t._acc ? accountName(t._acc) : t.account || "Live"] },
  { id: "firm", label: "Firm", keys: (t) => [t._firm] },
  { id: "phase", label: "Stage", keys: (t) => [{ eval: "Evaluation", funded: "Funded", live: "Live", none: "No account" }[t._phase]] },
  { id: "status", label: "Account status", keys: (t) => [t._acc ? STATUS[t._acc.status]?.label : "No account"] },
  { id: "gamble", label: "Gamble", keys: (t) => [isGamble(t) ? "Gamble" : "Planned"] },
  { id: "adherence", label: "Plan followed", keys: (t) => [{ followed: "Followed plan", broke: "Broke plan" }[adherenceOf(t)] || "Not set"] },
  { id: "grade", label: "Grade", keys: (t) => [t.grade || "Not graded"], sort: "key" },
  { id: "checkin", label: "Check-in: followed plan", keys: (t) => [{ yes: "Yes", partly: "Partly", no: "No" }[t._checkin] || "No check-in"] },
  { id: "mood", label: "Check-in: mood", keys: (t) => [t._mood || "No check-in"] },
  { id: "habit", label: "Habits the app spotted", keys: (t) => (t._habits?.length ? t._habits : ["None spotted"]) },
  { id: "daygrade", label: "Day grade", keys: (t) => [t._dayGrade ? "Day " + t._dayGrade : "Day not graded"], sort: "key" },
  { id: "copy", label: "Copy trader", keys: (t) => [t.ct || "Own trade"] },
  { id: "hold", label: "Hold time", keys: (t) => {
      const m = minutesBetween(t.entryTime, t.exitTime);
      if (m == null) return [];
      return [HOLD.find(([a, b]) => m >= a && m < b)[2]];
    }, order: HOLD.map((h) => h[2]) },
  { id: "month", label: "Month", keys: (t) => (t.date ? [t.date.slice(0, 7)] : []), sort: "key" },
  { id: "year", label: "Year", keys: (t) => (t.date ? [t.date.slice(0, 4)] : []), sort: "key" },
];

function normEmotion(e) {
  const s = (e || "").trim().toLowerCase();
  if (!s) return "Not set";
  if (s.includes("revenge")) return "Revenge";
  if (s.includes("fomo")) return "FOMO";
  if (s.includes("scared") || s.includes("fear") || s.includes("nervous")) return "Fearful";
  if (s.includes("calm")) return "Calm";
  if (s.includes("greed")) return "Greedy";
  if (s.includes("confus")) return "Confused";
  if (s.includes("confident")) return "Confident";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function breakdown(trades, dimId) {
  const dim = DIMENSIONS.find((d) => d.id === dimId) || DIMENSIONS[0];
  const groups = new Map();
  for (const t of trades.filter(countsAsTrade)) for (const k of dim.keys(t)) (groups.get(k) || groups.set(k, []).get(k)).push(t);
  let rows = [...groups].map(([key, list]) => {
    const s = summarize(list);
    return { key, n: list.length, net: s.net, winRate: s.winRate, avg: list.length ? s.net / list.length : 0, pf: s.profitFactor };
  });
  if (dim.order) rows.sort((a, b) => idx(dim.order, a.key) - idx(dim.order, b.key));
  else if (dim.sort === "key") rows.sort((a, b) => a.key.localeCompare(b.key));
  else rows.sort((a, b) => b.n - a.n || b.net - a.net);
  return rows;
}
const idx = (arr, k) => (arr.indexOf(k) === -1 ? 999 : arr.indexOf(k));

export function dailySeries(trades) {
  const days = new Map();
  for (const t of trades) if (t.date) days.set(t.date, (days.get(t.date) || 0) + t.netPnl);
  return [...days].sort(([a], [b]) => a.localeCompare(b));
}

export function kpis(trades) {
  const s = summarize(trades);
  const days = dailySeries(trades);
  const green = days.filter(([, p]) => p > 0).length;
  return {
    ...s,
    days: days.length,
    greenDays: green,
    bestDay: days.reduce((m, d) => (d[1] > m[1] ? d : m), ["", -Infinity]),
    worstDay: days.reduce((m, d) => (d[1] < m[1] ? d : m), ["", Infinity]),
  };
}

// Followed or broke the plan. A gamble or a "Broke rules" tag counts as broken even if not marked.
export function adherenceOf(t) {
  if (t.adherence === "followed" || t.adherence === "broke") return t.adherence;
  if (isGamble(t) || splitList(t.mistake).includes("Broke rules")) return "broke";
  return "";
}

// A trade counts as reviewed once it has any tag or note about how it went.
export const isReviewed = (t) => !!(t.strat || t.emo || (t.mistake && t.mistake !== "None") || t.adherence || t.grade || t.lesson);

const WEEK_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Weekday and hour a trade happened, on this device's clock or New York's.
export function whenOf(t, tz = "local") {
  const time = t.entryTime || t.exitTime;
  if (!t.date || !time) return null;
  if (tz === "et") {
    const at = t.entryAt || t.exitAt ? new Date(t.entryAt || t.exitAt) : momentIn(t.date, time) || new Date(NaN);
    if (isNaN(at)) return null;
    const c = nyClock(at);
    return { day: WEEKDAYS[c.dow], hour: Math.floor(c.mins / 60) };
  }
  return { day: WEEKDAYS[new Date(t.date + "T12:00").getDay()], hour: Number(time.slice(0, 2)) };
}

export function heatmap(trades, tz = "local") {
  const cells = new Map();
  for (const t of trades) {
    if (!countsAsTrade(t)) continue;
    const w = whenOf(t, tz);
    if (!w) continue;
    const k = w.day + "|" + w.hour;
    const c = cells.get(k) || { day: w.day, hour: w.hour, n: 0, net: 0, wins: 0 };
    c.n++;
    c.net += t.netPnl;
    if (t.outcome === "W") c.wins++;
    cells.set(k, c);
  }
  const list = [...cells.values()];
  const hours = [...new Set(list.map((c) => c.hour))].sort((a, b) => a - b);
  const days = WEEK_ORDER.filter((d) => list.some((c) => c.day === d));
  const max = Math.max(1, ...list.map((c) => Math.abs(c.net)));
  const ranked = list.filter((c) => c.n >= 2).sort((a, b) => b.net - a.net);
  return { cells, hours, days, max, best: ranked.slice(0, 3), worst: ranked.slice(-3).reverse().filter((c) => c.net < 0) };
}

export function rSeries(trades) {
  const ordered = trades.filter(countsAsTrade).sort((a, b) => (a.date + (a.entryTime || a.exitTime || "")).localeCompare(b.date + (b.entryTime || b.exitTime || "")));
  let sum = 0;
  const out = [];
  for (const t of ordered) {
    const r = rMultipleOf(t);
    if (r == null || !isFinite(r)) continue;
    sum += r;
    out.push([t.date, sum]);
  }
  return out;
}

// What sits behind the headline: concentration, the best trade's share and how long drawdowns last.
export function beyond(trades) {
  const s = summarize(trades);
  const days = dailySeries(trades);
  const best = days.reduce((m, d) => (d[1] > m[1] ? d : m), ["", 0]);
  trades = trades.filter(countsAsTrade);
  const bestTrade = trades.reduce((m, t) => (!m || t.netPnl > m.netPnl ? t : m), null);
  let peak = 0, eq = 0, ddStart = null, maxDd = 0, maxDdFrom = "", maxDdTo = "", recovered = true, longest = 0;
  for (const [d, p] of days) {
    eq += p;
    if (eq >= peak) {
      if (ddStart) longest = Math.max(longest, daysBetween(ddStart, d));
      peak = eq;
      ddStart = null;
    } else {
      ddStart = ddStart || d;
      if (peak - eq > maxDd) {
        maxDd = peak - eq;
        maxDdFrom = ddStart;
        maxDdTo = d;
      }
    }
  }
  recovered = !ddStart;
  const known = trades.filter((t) => adherenceOf(t));
  return {
    payoff: s.payoff,
    bestDayShare: s.net > 0 && best[1] > 0 ? best[1] / s.net : null,
    bestDay: best,
    withoutBest: bestTrade ? s.net - bestTrade.netPnl : 0,
    bestTrade,
    maxDd,
    maxDdFrom,
    maxDdTo,
    inDrawdown: !recovered,
    drawdownNow: recovered ? 0 : peak - eq,
    longestDdDays: longest,
    adherence: known.length ? known.filter((t) => adherenceOf(t) === "followed").length / known.length : null,
    adherenceKnown: known.length,
    reviewed: trades.length ? trades.filter(isReviewed).length / trades.length : null,
    untagged: trades.filter((t) => !splitList(t.strat).length).length,
  };
}
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);

// Monday-start weeks, newest first, each with the numbers a weekly review needs.
export const weekOf = (date) => {
  const d = new Date(date + "T12:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDate(d);
};
export function weeks(trades) {
  const m = new Map();
  for (const t of trades) if (t.date) (m.get(weekOf(t.date)) || m.set(weekOf(t.date), []).get(weekOf(t.date))).push(t);
  return [...m]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([week, list]) => {
      const s = summarize(list);
      const counted = list.filter(countsAsTrade);
      const mistakes = breakdown(list, "mistake").filter((r) => r.key !== "No mistake");
      const setups = breakdown(list, "strategy").filter((r) => r.key !== "Not set");
      return {
        week,
        trades: list,
        n: s.total,
        net: s.net,
        winRate: s.winRate,
        days: new Set(list.map((t) => t.date)).size,
        gambles: counted.filter(isGamble).length,
        gambleNet: counted.filter(isGamble).reduce((x, t) => x + t.netPnl, 0),
        topMistake: mistakes.sort((a, b) => a.net - b.net)[0] || null,
        bestSetup: setups.sort((a, b) => b.net - a.net)[0] || null,
        broke: counted.filter((t) => adherenceOf(t) === "broke").length,
      };
    });
}

// Income and spending by month for the last twelve months.
export function cashByMonth(txns, incomeSet, today = new Date()) {
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    out.push({ month: isoDate(d).slice(0, 7), income: 0, spend: 0 });
  }
  const by = new Map(out.map((r) => [r.month, r]));
  for (const t of txns) {
    if (t.pending) continue;
    const r = by.get((t.date || "").slice(0, 7));
    if (!r) continue;
    if (incomeSet.has(t.type)) r.income += Number(t.amount) || 0;
    else r.spend += Number(t.amount) || 0;
  }
  return out;
}

// Copied trades: the same instrument and side, entered in the same minute on two or more accounts, read as one trade.
const entryKey = (t) => (t.entryAt ? String(t.entryAt).slice(0, 16) : `${t.date}T${(t.entryTime || "").slice(0, 5)}`);
export function groupCopies(trades) {
  const buckets = new Map();
  const out = [];
  for (const t of trades) {
    if (!countsAsTrade(t) || (!t.entryTime && !t.entryAt)) {
      out.push({ kind: "single", t });
      continue;
    }
    const k = [t.date, t.instrument, t.contract || "", t.dir, entryKey(t)].join("|");
    if (!buckets.has(k)) {
      const g = { kind: "group", key: k, trades: [] };
      buckets.set(k, g);
      out.push(g);
    }
    buckets.get(k).trades.push(t);
  }
  return out.map((x) => {
    if (x.kind !== "group") return x;
    const accounts = new Set(x.trades.map((t) => t.account || "Live"));
    if (x.trades.length < 2 || accounts.size < 2) return x.trades.length === 1 ? { kind: "single", t: x.trades[0] } : x.trades.map((t) => ({ kind: "single", t }));
    const total = x.trades.reduce((s, t) => s + (t.netPnl || 0), 0);
    return { ...x, first: x.trades[0], n: x.trades.length, total, each: total / x.trades.length };
  }).flat();
}
