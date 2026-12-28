import { test } from "node:test";
import assert from "node:assert/strict";
import { periodStart, resultFacts } from "../src/app/results.js";
import { sample } from "../src/app/sample.js";

test("inclusive trading windows work across month ends and leap years", () => {
  assert.equal(periodStart("2027-01-03", "week"), "2026-12-28");
  assert.equal(periodStart("2026-03-31", "month"), "2026-03-01");
  assert.equal(periodStart("2026-01-15", "month"), "2025-12-16");
  assert.equal(periodStart("2024-02-29", "year"), "2023-03-01");
  assert.equal(periodStart("2026-02-29", "day"), null);
});

test("all accounts count copies separately and exclude private fields and backtests", () => {
  const rows = [...sample, { ...sample[2], account: "Private", notes: "Private" },
    { ...sample[0], _bt: true }, { ...sample[1], date: "2026-12-29" },
    { ...sample[2], netPnl: null }];
  const day = { end: "2026-12-28", period: "day", demo: true };
  const all = resultFacts(rows, day);
  assert.equal(all.pnl, "+$444.00");
  assert.deepEqual(all.metrics.map(m => m[1]), ["2", "4", "50%", "1"]);
  assert.match(all.caption, /Demo/);
  assert.doesNotMatch(JSON.stringify(all), /Summit|Private|session-/);
  const one = resultFacts(rows, { ...day, account: sample[0].account });
  assert.equal(one.pnl, "+$128.00");
  assert.equal(one.metrics[2][1], "33.3%");
  assert.doesNotMatch(JSON.stringify(one), /Summit/);
  const bt = resultFacts(rows, { ...day, backtest: true });
  assert.match(bt.caption, /Backtest/);
  assert.equal(bt.pnl, "\u2212$104.00");
  assert.equal(resultFacts(rows, { ...day, account: "Missing" }), null);
  assert.equal(resultFacts(rows, { ...day, end: "" }), null);
});

test("only closed results within the selected dates contribute to net and trading days", () => {
  const rows = ["2026-12-21","2026-12-22","2026-12-28","2026-12-29"].map(date => ({ ...sample[2], date }));
  const facts = resultFacts(rows, { end: "2026-12-28", period: "week" });
  assert.equal(facts.pnl, "+$632.00");
  assert.equal(facts.metrics[3][1], "2");
});