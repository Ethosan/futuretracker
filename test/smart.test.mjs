// Smart help: size limit, habit tags with review, worst hours, Monday recap, and every contract.
process.env.TZ = "Asia/Singapore";
import test from "node:test";
import assert from "node:assert/strict";
import { maxFromRule, riskPerContract, sizeLimit, spotHabits, worstHours, hourRange, weekRecap, smartConfig } from "../src/app/smart.js";
import { habitsOf } from "../src/app/analytics.js";
import { fromTradeSystem } from "../src/closed-trades.js";
import { setDayMode } from "../src/app/market.js";
import { newAccount } from "../src/app/model.js";

setDayMode("device");
const tr = (id, date, time, pnl, more = {}) => ({ id, date, entryTime: time, exitTime: time, instrument: "MNQ", dir: "Long", contracts: 1, netPnl: pnl, account: "A1", ...more });

test("firm contract limits read as minis and micros", () => {
  assert.deepEqual(maxFromRule("4 minis / 40 micros"), { minis: 4, micros: 40 });
  assert.deepEqual(maxFromRule("5 micros"), { minis: null, micros: 5 });
  assert.deepEqual(maxFromRule(""), { minis: null, micros: null });
});

test("size limit: one full stop fits inside today's room, capped by the firm", () => {
  const trades = [tr("1", "2026-12-21", "22:00", -100, { entry: 21000, stop: 20975 }), tr("2", "2026-12-21", "23:00", 80, { entry: 21000, stop: 20975 })];
  assert.deepEqual(riskPerContract(trades, "MNQ"), { amount: 50, from: "stops" });
  const m = { phase: "eval", room: 1800, dllRoom: 420, rules: { maxContracts: "4 minis / 40 micros" } };
  const z = sizeLimit(newAccount(), m, trades);
  assert.equal(z.n, 7); // 90% of $420 is $378, ÷ $50 a contract
  assert.equal(z.instrument, "MNQ");
  assert.equal(sizeLimit(newAccount(), { ...m, dllRoom: 9000, room: 9000 }, trades).n, 40); // firm's cap
  assert.equal(sizeLimit(newAccount(), { ...m, dllRoom: -20 }, trades).n, 0);
  // From usual losses when no stops are logged; nothing to go on means no line at all.
  assert.equal(riskPerContract([tr("3", "2026-12-21", "22:00", -60, { contracts: 2 })], "MNQ").amount, 30);
  assert.equal(sizeLimit(newAccount(), m, []), null);
});

test("revenge trades: back in within 15 minutes of a loss at the same size or more; copies count once", () => {
  const trades = [
    tr("a", "2026-12-21", "22:00", -200),
    tr("a2", "2026-12-21", "22:00", -200, { account: "A2" }),
    tr("b", "2026-12-21", "22:10", 50),
    tr("b2", "2026-12-21", "22:10", 50, { account: "A2" }),
    tr("c", "2026-12-21", "23:30", 40),
  ];
  const h = spotHabits(trades);
  assert.deepEqual(h.get("b"), ["Revenge"]);
  assert.deepEqual(h.get("b2"), ["Revenge"]);
  assert.equal(h.get("c"), undefined);
  assert.equal(h.get("a"), undefined);
});

test("overtrading: trades past twice your usual day, once there's enough history", () => {
  const trades = [];
  for (let d = 14; d <= 18; d++) trades.push(tr("u" + d, `2026-12-${d}`, "22:00", 10), tr("v" + d, `2026-12-${d}`, "22:30", 10));
  for (let i = 0; i < 7; i++) trades.push(tr("x" + i, "2026-12-21", `2${i % 4}:${10 + i * 5}`, 5));
  const h = spotHabits(trades);
  const tagged = [...h.entries()].filter(([, v]) => v.includes("Overtrading")).map(([k]) => k);
  assert.equal(tagged.length, 2); // usual 2 a day → past 5 trades is too many
});

test("habit tags wait for review unless reviewing is off; a dismissed tag never counts", () => {
  const spotted = new Map([["t1", ["Revenge"]], ["t2", ["Revenge"]], ["t3", ["Revenge"]]]);
  const decisions = new Map([["t2", { Revenge: "yes" }], ["t3", { Revenge: "no" }]]);
  const review = { on: true, review: true, spotted, decisions };
  assert.deepEqual(habitsOf("t1", review), { tags: [], pending: ["Revenge"] });
  assert.deepEqual(habitsOf("t2", review), { tags: ["Revenge"], pending: [] });
  const auto = { ...review, review: false };
  assert.deepEqual(habitsOf("t1", auto), { tags: ["Revenge"], pending: [] });
  assert.deepEqual(habitsOf("t3", auto), { tags: [], pending: [] });
  assert.deepEqual(habitsOf("t1", { ...review, on: false }), { tags: [], pending: [] });
});

test("worst hours: an hour you usually lose in, from your last trades in it", () => {
  const trades = [];
  for (let d = 1; d <= 11; d++) trades.push(tr("w" + d, `2026-12-${String(d).padStart(2, "0")}`, "23:20", d <= 9 ? -50 : 30));
  for (let d = 1; d <= 11; d++) trades.push(tr("g" + d, `2026-12-${String(d).padStart(2, "0")}`, "22:20", 40));
  const bad = worstHours(trades);
  assert.deepEqual([...bad.keys()], [23]);
  assert.equal(bad.get(23).lost, 9);
  assert.equal(bad.get(23).n, 11);
  assert.equal(hourRange(23), "between 11 PM and midnight");
});

test("Monday recap: last week's total, best and worst setup", () => {
  const trades = [tr("r1", "2026-12-15", "22:00", 300, { strat: "ORB" }), tr("r2", "2026-12-16", "22:00", -120, { strat: "VWAP reclaim" }), tr("r3", "2026-12-22", "22:00", 999)];
  const r = weekRecap(trades, "2026-12-21", { name: "Tradeify 50K #01", room: 300 });
  assert.equal(r.net, 180);
  assert.equal(r.trades, 2);
  assert.deepEqual(r.best, { name: "ORB", net: 300 });
  assert.deepEqual(r.worst, { name: "VWAP reclaim", net: -120 });
  assert.equal(weekRecap(trades, "2026-12-07"), null);
});

test("every feature can be turned off, and all start on", () => {
  assert.deepEqual(smartConfig({}), { size: true, habits: true, reviewHabits: true, hours: true, recap: true });
  assert.equal(smartConfig({ smart: { hours: false } }).hours, false);
});

test("full-size contracts from the extension are kept, not skipped", () => {
  const row = (symbol) => ({ name: "Tradeify | abc123", n: 1, symbol, side: "Long", qty: 1, pnl: 10, time: "Exit Dec 22, 10:00 AM EST", observed: Date.parse("2026-12-23"), sourceId: symbol });
  assert.equal(fromTradeSystem(row("NQH7")).trade.instrument, "NQ");
  assert.equal(fromTradeSystem(row("MNQH7")).trade.instrument, "MNQ");
  assert.equal(fromTradeSystem(row("CME:ES1!")).trade.instrument, "ES");
  assert.equal(fromTradeSystem(row("ZB")), null);
});
