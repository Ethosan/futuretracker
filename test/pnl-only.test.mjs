import { alertsFor } from "../src/app/alert-rules.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { tradeToRow, rowsToTrades, countsAsTrade } from "../src/trade.js";
import { COLUMNS } from "../src/constants.js";
import { dailyTotals, summarize } from "../src/stats.js";
import { accountMetrics } from "../src/app/model.js";
import { breakdown, kpis, weeks, groupCopies } from "../src/app/analytics.js";
import { resultFacts } from "../src/app/results.js";
import { sample } from "../src/app/sample.js";

const entries = [
  { ...sample[2], entryTime: "09:00", netPnl: 100 },
  { ...sample[1], excludeFromStats: "1", netPnl: -50 },
  { ...sample[2], entryTime: "10:00", netPnl: 150 },
];
const date = entries[0].date;

test("P&L-only losses affect equity without interrupting a winning streak", () => {
  const s = kpis(entries);
  assert.equal(s.net, 200);
  assert.equal(s.maxDrawdown, 50);
  assert.equal(s.total, 2);
  assert.equal(s.avg, 125);
  assert.equal(s.winRate, 100);
  assert.equal(s.streak, 2);
  assert.deepEqual(breakdown(entries, "strategy").map(g => [g.key, g.net]), [["Pullback", 250]]);
  assert.equal(weeks(entries)[0].n, 2);
  assert.equal(weeks(entries)[0].net, 200);
  assert.deepEqual(dailyTotals(entries, 2026)[date], { trades: 2, wins: 2, pnl: 200 });
  const restored = summarize(entries.map(t => ({ ...t, excludeFromStats: "" })));
  assert.equal(restored.net, 200);
  assert.equal(restored.total, 3);
  assert.equal(restored.streak, 1);
});

test("the flag never changes account rules or financial results", () => {
  const a = { id: "x", label: entries[0].account, size: 50000, status: "eval", rules: { eval: { start: 50000, dd: 2000, ddType: "static" } } };
  const before = accountMetrics(a, entries.map(t => ({ ...t, excludeFromStats: "" })), [], date);
  const after = accountMetrics(a, entries, [], date);
  assert.equal(after.pnl, 200);
  assert.equal(after.room, 2200);
  assert.equal(after.trades, 2);
  const only = accountMetrics(a, [{ ...entries[1], netPnl: -1900 }], [], date);
  assert.equal(only.trades, 0);
  assert.equal(only.room, 100);
  assert.ok(alertsFor(a, only).some(alert => alert.kind === "room"));
  assert.equal(after.tradingDays, 1);
  for (const key of ["room", "balance", "consistency", "tradingDays", "todayPnl"]) assert.equal(after[key], before[key]);
});

test("flag survives column serialization, older records count and P&L-only cards disclose exclusions", () => {
  const row = tradeToRow(entries[1]);
  const [loaded] = rowsToTrades([COLUMNS, COLUMNS.map(k => row[k])]);
  assert.equal(countsAsTrade(loaded), false);
  assert.equal(countsAsTrade({}), true);
  const card = resultFacts([loaded], { period: "day", end: date });
  assert.equal(card.pnl, "\u2212$50.00");
  assert.deepEqual(card.metrics.slice(1), [["Trades","0"],["Win rate","N/A"],["P&L only","1"]]);
  const gain = { ...loaded, netPnl: 20, outcome: "W" };
  assert.equal(summarize([gain]).total, 0);
  assert.equal(summarize([gain]).net, 20);
  assert.equal(groupCopies([gain, { ...gain, account:"Other", excludeFromStats:"" }]).length, 2);
});