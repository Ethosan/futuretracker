// Signal tags: names, stats per signal, the trade count before a signal is judged, renames and the sheet column.
import test from "node:test";
import assert from "node:assert/strict";
import { signalsOf, signalNames, signalsByUse, signalStats, signalMin, cleanSignal, renameOnTrades, SIGNAL_MIN } from "../src/app/signals.js";
import { breakdown } from "../src/app/analytics.js";
import { COLUMNS, SIGNALS } from "../src/constants.js";
import { tradeToRow } from "../src/trade.js";

const T = (netPnl, signals = "", extra = {}) => ({ id: String(Math.random()), date: "2026-12-01", netPnl, outcome: netPnl > 0 ? "W" : netPnl < 0 ? "L" : "BE", signals, ...extra });

test("a new journal starts with the five signals; your saved list replaces them", () => {
  assert.deepEqual(signalNames({}), SIGNALS);
  assert.equal(SIGNALS.length, 5);
  assert.deepEqual(signalNames({ signals: ["CVD absorption", "VWAP reclaim"] }), ["CVD absorption", "VWAP reclaim"]);
  assert.deepEqual(signalNames({ signals: [] }), []);
});

test("the trade sheet lists your signals most used first, keeping your order for ties", () => {
  const trades = [T(10, "Order flow"), T(5, "Order flow | CVD absorption"), T(-5, "Retired name")];
  const order = signalsByUse({ signals: ["Breakout channel", "CVD absorption", "Order flow"] }, trades);
  assert.deepEqual(order, ["Order flow", "CVD absorption", "Breakout channel"]);
});

test("a trade's signals are read from the sheet column, several per trade", () => {
  assert.deepEqual(signalsOf({ signals: "CVD absorption | Support/resistance" }), ["CVD absorption", "Support/resistance"]);
  assert.deepEqual(signalsOf({}), []);
  assert.ok(COLUMNS.includes("signals"));
  assert.deepEqual(COLUMNS.slice(-3), ["signals","contract","excludeFromStats"]); // new columns go at the end so older sheets only grow
  assert.equal(tradeToRow({ id: "1", signals: "Order flow" }).signals, "Order flow");
});

test("each signal gets trade count, win rate, average R and P&L", () => {
  const trades = [
    T(200, "CVD absorption", { entry: "100", exit: "110", stop: "95", contracts: "1", instrument: "MNQ", dir: "Long" }),
    T(-100, "CVD absorption | Order flow", { entry: "100", exit: "95", stop: "95", contracts: "1", instrument: "MNQ", dir: "Long" }),
    T(50, "Order flow"),
    T(30, ""),
  ];
  const st = signalStats(trades, 2);
  const cvd = st.rows.find((r) => r.key === "CVD absorption");
  assert.equal(cvd.n, 2);
  assert.equal(cvd.wins, 1);
  assert.equal(cvd.winRate, 50);
  assert.equal(cvd.net, 100);
  assert.equal(cvd.rCount, 2);
  assert.ok(cvd.avgR != null);
  const of = st.rows.find((r) => r.key === "Order flow");
  assert.equal(of.n, 2);
  assert.equal(of.net, -50);
  assert.equal(of.rCount, 1); // the trade without a stop has no R
  assert.equal(st.untagged, 1);
  assert.equal(st.tagged, 3);
});

test("a signal is judged only once it has enough trades, and the rest say how many are left", () => {
  const trades = [...Array(50)].map((_, i) => T(i % 2 ? 40 : -20, "Breakout channel")).concat([...Array(12)].map(() => T(90, "QQQ 0DTE put/call")));
  const st = signalStats(trades);
  assert.equal(st.min, SIGNAL_MIN);
  assert.equal(SIGNAL_MIN, 50);
  const [first, second] = st.rows;
  assert.equal(first.key, "Breakout channel"); // judged signals come first, even with less P&L
  assert.equal(first.enough, true);
  assert.equal(second.enough, false);
  assert.equal(second.left, 38);
});

test("the trade count for judging can be set to 20, 30, 50 or 100 only", () => {
  assert.equal(signalMin({}), 50);
  assert.equal(signalMin({ signalMin: 30 }), 30);
  assert.equal(signalMin({ signalMin: 7 }), 50);
});

test("signals show as a breakdown in Insights, with untagged trades as No signal", () => {
  const rows = breakdown([T(10, "Order flow"), T(-5, "")], "signal");
  assert.deepEqual(rows.map((r) => r.key).sort(), ["No signal", "Order flow"]);
});

test("a new signal name is tidied, and renaming changes only trades that carry it", () => {
  assert.equal(cleanSignal("  VWAP   reclaim "), "VWAP reclaim");
  assert.equal(cleanSignal("A | B"), "A / B");
  assert.equal(cleanSignal("x".repeat(60)).length, 40);
  const trades = [T(1, "Order flow | CVD absorption"), T(1, "Breakout channel")];
  const changed = renameOnTrades(trades, "Order flow", "Tape read");
  assert.equal(changed.length, 1);
  assert.equal(changed[0].signals, "Tape read | CVD absorption");
  // Renaming onto a name the trade already has keeps one copy.
  assert.equal(renameOnTrades([T(1, "A | B")], "A", "B")[0].signals, "B");
});
