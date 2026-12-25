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
