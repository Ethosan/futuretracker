// Filters and breakdowns for the Insights screen. Pure functions over normalized trades.
import { summarize } from "../stats.js";
import { splitList, isoDate } from "../format.js";
import { minutesBetween } from "../trade.js";
import { phaseOn, accountName, STATUS } from "./model.js";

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
export function enrich(trades, accounts) {
  const byLabel = new Map(accounts.map((a) => [a.label, a]));
  return trades.map((t) => {
    const a = byLabel.get(t.account || "Live") || null;
    return { ...t, _acc: a, _phase: a ? phaseOn(a, t.date) : "none", _firm: a?.firmName || a?.firm || "No firm" };
  });
}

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
const hourOf = (t) => (t.entryTime || "").slice(0, 2);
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
  for (const t of trades) for (const k of dim.keys(t)) (groups.get(k) || groups.set(k, []).get(k)).push(t);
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
