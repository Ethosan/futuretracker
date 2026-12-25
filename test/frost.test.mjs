// Frost: account status groups, account numbers for twins, and the demo's spread of accounts.
import test from "node:test";
import assert from "node:assert/strict";
import { accountState, accountTag, firmOf } from "../src/app/status.js";
import { newAccount } from "../src/app/model.js";

const base = (over = {}) => ({ phase: "eval", trades: 3, pnl: 500, target: 3000, targetPct: 500 / 3000, roomPct: 0.9, room: 1800, todayPnl: 0, dll: 1000, dllRoom: 1000, minDays: null, tradingDays: 3, consistency: null, consistencyLimit: null, hints: [], rules: {}, ...over });

test("accounts sort into need care, payout ready and on track", () => {
  const a = newAccount({ status: "eval", firmName: "Tradeify", size: 50000, label: "TFY-50K-4821" });
  assert.deepEqual(accountState(a, base()), { group: "ok", line: "$2,500 to pass", tone: "" });
  const low = accountState(a, base({ room: 300, roomPct: 0.15 }));
  assert.equal(low.group, "care");
  assert.equal(low.line, "$300 above the floor");
  const dll = accountState(a, base({ todayPnl: -850, dllRoom: 150 }));
  assert.equal(dll.group, "care");
  assert.equal(dll.line, "$150 daily loss left");
  const f = newAccount({ status: "funded", firmName: "Lucid Trading", size: 50000 });
  assert.equal(accountState(f, base({ phase: "funded", hints: [{ kind: "payout" }] })).group, "payout");
  assert.equal(accountState(f, base({ phase: "funded", minDays: 5, winDays: 2, target: null })).line, "Payout in 3 days");
  assert.equal(accountState(newAccount({ status: "pending" }), base()).line, "Not started");
});

test("twins are told apart by the last digits of the account number", () => {
  assert.equal(accountTag({ label: "TFY-SEL-50K-01" }), "#01");
  assert.equal(accountTag({ label: "Prop · TradeSystem · PAAPEX123456789" }), "#6789");
  assert.equal(accountTag({ label: "Prop" }), "");
  assert.equal(firmOf({ firmName: "Lucid Trading" }), "Lucid");
});

import { templateFrom, matchSavedPlan, blankRules } from "../src/app/model.js";
import { enrich, DIMENSIONS } from "../src/app/analytics.js";

test("a plan entered by hand is saved whole and fills the next account like it", () => {
  const rules = { eval: { ...blankRules(50000), target: 3000, dd: 2000, dll: 1000 }, funded: { ...blankRules(50000), dd: 2000, consistency: 40, minPayout: 500, payoutCap: 2000, split: "90/10" } };
  const a = newAccount({ firm: "other", firmName: "Apex Trader", planName: "Rithmic 50K", size: 50000, cost: 167, rules });
  const t = templateFrom(a);
  assert.equal(t.kind, "plan");
  assert.equal(t.id, "plan_apex-trader_rithmic-50k_50000");
  assert.equal(t.rules.funded.payoutCap, 2000);
  assert.equal(t.price, 167);
  const next = newAccount({ firm: "other", firmName: "Apex Trader", planName: "rithmic 50k", size: 50000 });
  assert.equal(matchSavedPlan(next, [t])?.id, t.id);
  assert.equal(matchSavedPlan({ ...next, size: 100000 }, [t]), null);
  assert.equal(templateFrom(newAccount({ firm: "tradeify", plan: "tradeify-select-40", rules })), null);
  assert.equal(templateFrom(newAccount({ firm: "other", planName: "Empty" })), null);
});

test("trades carry the day's grade for insights", () => {
  const [t] = enrich([{ id: "1", date: "2026-12-24", netPnl: 10 }], [], [{ date: "2026-12-24", grade: "B" }]);
  assert.equal(t._dayGrade, "B");
  const dim = DIMENSIONS.find((d) => d.id === "daygrade");
  assert.deepEqual(dim.keys(t), ["Day B"]);
});
