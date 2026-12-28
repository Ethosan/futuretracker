import { countsAsTrade } from "../trade.js";
// Help that works itself out from your trades: a size limit for today, habit tags, your worst hours and
// a Monday recap. Pure functions: no DOM, no store.
import { POINT_VALUE, MICROS } from "../constants.js";
import { momentIn } from "./market.js";

export const SMART_DEFAULTS = { size: true, habits: true, reviewHabits: true, hours: true, recap: true };
export const smartConfig = (settings = {}) => ({ ...SMART_DEFAULTS, ...(settings.smart || {}) });

const median = (xs) => {
  const s = xs.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mostCommon = (xs) => {
  const n = new Map();
  for (const x of xs) if (x) n.set(x, (n.get(x) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
};

// "4 minis / 40 micros" → { minis: 4, micros: 40 }.
export function maxFromRule(text) {
  const s = String(text || "");
  const minis = /(\d+)\s*minis?\b/i.exec(s);
  const micros = /(\d+)\s*micros?\b/i.exec(s);
  const bare = !minis && !micros ? /^\s*(\d+)\s*$/.exec(s) : null;
  return { minis: minis ? +minis[1] : bare ? +bare[1] : null, micros: micros ? +micros[1] : null };
}

// What one contract usually risks for you on an instrument: your stop distance where you logged one,
// otherwise your usual loss per contract.
export function riskPerContract(trades, instrument) {
  const mine = trades.filter((t) => t.instrument === instrument);
  const pv = POINT_VALUE[instrument] || 1;
  const fromStops = median(mine.filter((t) => t.entry && t.stop).map((t) => Math.abs(t.entry - t.stop) * pv));
  if (fromStops) return { amount: fromStops, from: "stops" };
  const fromLosses = median(mine.filter((t) => (t.netPnl || 0) < 0).map((t) => Math.abs(t.netPnl) / (Number(t.contracts) || 1)));
  return fromLosses ? { amount: fromLosses, from: "losses" } : null;
}

// How many contracts one full stop-out can take today and still leave a tenth of the room to spare before
// the daily loss limit or the drawdown floor, capped by the firm's own contract limit.
export function sizeLimit(a, m, accountTrades, allTrades = accountTrades) {
  if (!m || m.phase === "live" || m.phase === "none") return null;
  const rooms = [m.room, m.dllRoom].filter((x) => x != null);
  if (!rooms.length) return null;
  const budget = Math.min(...rooms);
  const instrument = mostCommon(accountTrades.map((t) => t.instrument)) || mostCommon(allTrades.map((t) => t.instrument));
  if (!instrument) return null;
  const risk = riskPerContract(accountTrades, instrument) || riskPerContract(allTrades, instrument);
  if (!risk) return null;
  const max = maxFromRule(m.rules?.maxContracts);
  const cap = MICROS.has(instrument) ? max.micros ?? (max.minis != null ? max.minis * 10 : null) : max.minis;
  // Keep a tenth of the room spare: a loss that uses all of it puts the account at its limit, and slippage or
  // a bigger-than-usual loss can go past it.
  const SPARE = 0.9;
  let n = budget > 0 ? Math.floor((budget * SPARE) / risk.amount) : 0;
  const capped = cap != null && n > cap;
  if (capped) n = cap;
  return { n, instrument, risk: Math.round(risk.amount), budget: Math.round(budget), cap, capped, from: risk.from };
}

// One row per idea, so a trade copied to five accounts counts once.
const ideaKey = (t) => [t.date, t.instrument, t.dir, (t.entryTime || t.exitTime || "").slice(0, 5)].join("|");
const atOf = (t, which = "entry") => {
  const iso = which === "entry" ? t.entryAt || t.exitAt : t.exitAt || t.entryAt;
  if (iso) return new Date(iso);
  const time = which === "entry" ? t.entryTime || t.exitTime : t.exitTime || t.entryTime;
  return momentIn(t.date, time);
};

export const HABITS = {
  Revenge: "Back in within 15 minutes of a loss, with the same size or more",
  Overtrading: "More trades than your usual day",
};

// Habits the app can spot by itself, by trade id. Copies of one trade share its tags.
export function spotHabits(trades) {
  const ideas = new Map();
  for (const t of trades) {
    if (!countsAsTrade(t)) continue;
    const k = ideaKey(t);
    if (!ideas.has(k)) ideas.set(k, { k, date: t.date, contracts: Number(t.contracts) || 1, pnl: 0, at: atOf(t), out: atOf(t, "exit"), ids: [] });
    const g = ideas.get(k);
    g.pnl += t.netPnl || 0;
    g.ids.push(t.id);
  }
  const byDay = new Map();
  for (const g of ideas.values()) {
    if (!g.at || isNaN(g.at)) continue;
    if (!byDay.has(g.date)) byDay.set(g.date, []);
    byDay.get(g.date).push(g);
  }
  const counts = [...byDay.values()].map((d) => d.length);
  const usual = median(counts) || 0;
  const tooMany = Math.max(usual * 2, usual + 3, 5);
  const out = new Map();
  const tag = (g, name) => {
    for (const id of g.ids) out.set(id, [...(out.get(id) || []), name]);
  };
  for (const day of byDay.values()) {
    day.sort((x, y) => x.at - y.at);
    day.forEach((g, i) => {
      const prev = day[i - 1];
      if (prev && prev.pnl < 0 && prev.out && g.at - prev.out >= 0 && g.at - prev.out <= 15 * 60000 && g.contracts >= prev.contracts) tag(g, "Revenge");
      if (counts.length >= 5 && i + 1 > tooMany) tag(g, "Overtrading");
    });
  }
  return out;
}

// The hours of day (on this device's clock) you lose in most, from your recent trades.
export function worstHours(trades, { minTrades = 8, maxWin = 0.35, last = 12 } = {}) {
  const ideas = new Map();
  for (const t of trades) {
    const at = atOf(t);
    if (!at || isNaN(at)) continue;
    if (!countsAsTrade(t)) continue;
    const k = ideaKey(t);
    if (!ideas.has(k)) ideas.set(k, { at, hour: at.getHours(), pnl: 0 });
    ideas.get(k).pnl += t.netPnl || 0;
  }
  const byHour = new Map();
  for (const g of [...ideas.values()].sort((x, y) => y.at - x.at)) {
    if (!byHour.has(g.hour)) byHour.set(g.hour, []);
    const list = byHour.get(g.hour);
    if (list.length < last) list.push(g);
  }
  const bad = new Map();
  for (const [hour, list] of byHour) {
    if (list.length < minTrades) continue;
    const lost = list.filter((g) => g.pnl < 0).length;
    const net = list.reduce((s, g) => s + g.pnl, 0);
    if ((list.length - lost) / list.length <= maxWin && net < 0) bad.set(hour, { hour, lost, n: list.length, net });
  }
  return bad;
}

const hourWord = (h) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} AM` : `${h - 12} PM`);
export const hourRange = (h) => `between ${hourWord(h)} and ${hourWord((h + 1) % 24)}`;

// Last week in numbers: total, best and worst setup, and the rule you came closest to breaking.
export function weekRecap(trades, weekStart, closest = null) {
  const end = new Date(weekStart + "T12:00:00Z");
  const from = new Date(end);
  from.setUTCDate(from.getUTCDate() - 7);
  const f = from.toISOString().slice(0, 10);
  const list = trades.filter((t) => t.date >= f && t.date < weekStart);
  if (!list.length) return null;
  const net = list.reduce((s, t) => s + (t.netPnl || 0), 0);
  const bySetup = new Map();
  for (const t of list) if (countsAsTrade(t) && t.strat) bySetup.set(t.strat, (bySetup.get(t.strat) || 0) + (t.netPnl || 0));
  const ranked = [...bySetup.entries()].sort((a, b) => b[1] - a[1]);
  const best = ranked[0] && ranked[0][1] > 0 ? { name: ranked[0][0], net: ranked[0][1] } : null;
  const worst = ranked.at(-1) && ranked.at(-1)[1] < 0 ? { name: ranked.at(-1)[0], net: ranked.at(-1)[1] } : null;
  const days = new Set(list.map((t) => t.date)).size;
  return { from: f, net, trades: new Set(list.filter(countsAsTrade).map(ideaKey)).size, days, best, worst, closest };
}
