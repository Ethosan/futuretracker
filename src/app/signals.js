import { countsAsTrade } from "../trade.js";
// Signal tags: what triggered each trade (a put/call reading, a breakout channel, CVD absorption, ...).
// You pick one or more per trade, then see win rate, average R and P&L for each signal once it has enough trades.
import { SIGNALS } from "../constants.js";
import { splitList } from "../format.js";
import { summarize } from "../stats.js";

// Trades a signal needs before its numbers say much. You can change it on the Signals screen.
export const SIGNAL_MIN = 50;
export const SIGNAL_MINS = [20, 30, 50, 100];

export const signalsOf = (t) => splitList(t?.signals);

export const signalMin = (settings) => (SIGNAL_MINS.includes(Number(settings?.signalMin)) ? Number(settings.signalMin) : SIGNAL_MIN);

// Your signal names: the saved list, or the starting five until you change it.
// A name you remove leaves the list but stays on trades already tagged with it, so their numbers still show.
export function signalNames(settings) {
  return Array.isArray(settings?.signals) ? [...settings.signals] : [...SIGNALS];
}

// Your list with the ones you use most first, so the likely signal is one tap away.
export function signalsByUse(settings, trades = []) {
  const names = signalNames(settings);
  const use = new Map();
  for (const t of trades) for (const s of signalsOf(t)) use.set(s, (use.get(s) || 0) + 1);
  return names.map((s, i) => [s, use.get(s) || 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([s]) => s);
}

// A new name, tidied: trimmed, single spaces, no "|" (it separates names on the sheet), at most 40 characters.
export function cleanSignal(name) {
  return String(name || "").replace(/\|/g, "/").replace(/\s+/g, " ").trim().slice(0, 40);
}

// One row per signal with trades: count, wins, win rate, average R (on trades with a stop), net P&L,
// and whether it has enough trades to judge. Signals you judge come first, best P&L first; the rest by count.
export function signalStats(trades, min = SIGNAL_MIN) {
  trades = trades.filter(countsAsTrade);
  const groups = new Map();
  let none = 0;
  for (const t of trades) {
    const tags = signalsOf(t);
    if (!tags.length) none++;
    for (const s of tags) (groups.get(s) || groups.set(s, []).get(s)).push(t);
  }
  const rows = [...groups].map(([key, list]) => {
    const s = summarize(list);
    return { key, n: list.length, wins: s.wins, winRate: s.winRate, avgR: s.avgR, rCount: s.rCount, net: s.net, avg: s.avg, enough: list.length >= min, left: Math.max(0, min - list.length) };
  });
  rows.sort((a, b) => (b.enough - a.enough) || (a.enough ? b.net - a.net : b.n - a.n || b.net - a.net));
  return { rows, untagged: none, tagged: trades.length - none, min };
}

// Renames a signal on every trade that has it. Returns only the trades that changed.
export function renameOnTrades(trades, from, to) {
  return trades
    .filter((t) => signalsOf(t).includes(from))
    .map((t) => ({ ...t, signals: [...new Set(signalsOf(t).map((s) => (s === from ? to : s)))].join(" | ") }));
}
