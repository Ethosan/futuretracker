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

import { groupCopies } from "../src/app/analytics.js";
import { alertsFor, inQuietHours, ALERT_DEFAULTS } from "../src/app/alert-rules.js";
import { payoutPlan, checkinStreak } from "../src/app/status.js";

test("copied trades: same instrument, side and entry minute on two or more accounts read as one", () => {
  const t = (id, account, netPnl, entryTime = "09:42") => ({ id, date: "2026-12-21", instrument: "MNQ", dir: "Long", entryTime, account, netPnl });
  const out = groupCopies([t("1", "A", 40), t("2", "B", 46), t("3", "C", 43), t("4", "A", -10, "10:05")]);
  assert.equal(out.length, 2);
  assert.equal(out[0].kind, "group");
  assert.equal(out[0].n, 3);
  assert.equal(out[0].total, 129);
  assert.equal(out[0].each, 43);
  assert.equal(out[1].kind, "single");
  // Two fills on one account are scaling, not copying.
  assert.ok(groupCopies([t("1", "A", 1), t("2", "A", 2)]).every((x) => x.kind === "single"));
});

test("alerts follow your thresholds, and quiet hours wrap past midnight", () => {
  const a = newAccount({ status: "funded", firmName: "Tradeify", size: 50000, label: "TFY-50K-4821" });
  const m = { phase: "funded", trades: 4, todayPnl: -850, dll: 1000, dllRoom: 150, roomPct: 0.6, room: 1200, consistency: 30, tradingDays: 3, consistencyLimit: 40, hints: [] };
  const kinds = alertsFor(a, m, ALERT_DEFAULTS).map((x) => x.kind);
  assert.deepEqual(kinds, ["dll"]);
  const cfg = { ...ALERT_DEFAULTS, dll: { on: true, amount: 100 }, consistency: { on: true, pct: 25 } };
  assert.deepEqual(alertsFor(a, m, cfg).map((x) => x.kind), ["consistency"]);
  assert.equal(inQuietHours(ALERT_DEFAULTS, new Date(2026, 11, 25, 23, 30)), true);
  assert.equal(inQuietHours(ALERT_DEFAULTS, new Date(2026, 11, 25, 6, 59)), true);
  assert.equal(inQuietHours(ALERT_DEFAULTS, new Date(2026, 11, 25, 12, 0)), false);
});

test("payout estimates use the split and cap, and count trading days", () => {
  const a = newAccount({ status: "funded", size: 50000 });
  const rules = { split: "90/10", payoutCap: 1500, minPayout: 250 };
  const ready = payoutPlan(a, { phase: "funded", rules, cyclePnl: 2000, hints: [{ kind: "payout" }], trades: 5 }, "2026-12-22");
  assert.deepEqual([ready.ready, ready.amount, ready.when], [true, 1350, "Ready now"]); // capped at $1,500 requested, 90% of that reaches you
  const later = payoutPlan(a, { phase: "funded", rules, cyclePnl: 600, minDays: 5, winDays: 3, hints: [], trades: 5 }, "2026-12-23");
  assert.equal(later.date, "2026-12-28"); // Thu 24, skip Fri 25 holiday and the weekend: 2 more winning days lands on Mon 28
  assert.equal(later.amount, 540);
  const ev = payoutPlan(newAccount({ status: "eval" }), { phase: "eval", target: 3000, pnl: 2850, hints: [], rules: {} });
  assert.equal(ev.when, "After you pass, $150 to go");
});

test("check-in streak counts trading days in a row", () => {
  const days = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"].map((date) => ({ date, followed: "yes" }));
  assert.equal(checkinStreak(days, "2026-12-24"), 4);
  assert.equal(checkinStreak(days, "2026-12-28"), 4); // the weekend and the holiday don't break it
  assert.equal(checkinStreak(days.slice(1), "2026-12-24"), 3);
});

import { money } from "../src/app/ui.js";
import { accountMetrics } from "../src/app/model.js";

test("every case: money stays readable from zero to millions", () => {
  assert.equal(money(0), "$0");
  assert.equal(money(0, { sign: true }), "$0");
  assert.equal(money(-0.4, { sign: true }), "$0");
  assert.equal(money(-1070, { sign: true }), "−$1,070");
  assert.equal(money(52415), "$52,415");
  assert.equal(money(1136568, { sign: true }), "+$1.14M");
  assert.equal(money(-12500000), "−$12.5M");
  assert.equal(money(NaN), "$0");
});

test("every case: payouts with no profit show no amount, and a passed evaluation says so", () => {
  const f = newAccount({ status: "funded", size: 50000 });
  const none = payoutPlan(f, { phase: "funded", rules: { split: "90/10", minPayout: 250 }, cyclePnl: 0, minDays: 5, winDays: 0, hints: [], trades: 0 }, "2026-12-22");
  assert.equal(none.amount, null);
  const p = payoutPlan(newAccount({ status: "passed" }), { phase: "eval", target: 3000, pnl: 3200, hints: [{ kind: "passed" }], rules: {} });
  assert.equal(p.when, "Passed. Payouts start once it's funded");
});

test("every case: a green day counts toward payout when the plan sets no winning-day minimum", () => {
  const a = newAccount({ status: "funded", label: "F1", size: 50000, fundedAt: "2026-12-01", rules: { eval: blankRules(50000), funded: { ...blankRules(50000), dd: 2000, minDays: 3, minPayout: 250 } } });
  const trades = ["2026-12-02", "2026-12-03", "2026-12-04"].map((date, i) => ({ id: "x" + i, date, account: "F1", netPnl: 400 }));
  const m = accountMetrics(a, trades, [], "2026-12-05");
  assert.equal(m.winDays, 3);
  assert.ok(m.hints.some((h) => h.kind === "payout"));
  // All losses: nothing to pay out, nothing counted.
  const lost = accountMetrics(a, trades.map((t) => ({ ...t, netPnl: -100 })), [], "2026-12-05");
  assert.equal(lost.winDays, 0);
  assert.equal(lost.hints.some((h) => h.kind === "payout"), false);
});

test("manual payout checks never project a date or amount from a profitable cycle", () => {
  const rules = { reviewPayout: true, minPayout: 500, split: "90/10" };
  const m = { phase: "funded", rules, cyclePnl: 12000, minDays: 5, winDays: 7, hints: [], trades: 10 };
  const plan = payoutPlan(newAccount({ status: "funded" }), m);
  assert.equal(plan.ready, false);
  assert.equal(plan.date, null);
  assert.equal(plan.amount, null);
  assert.match(plan.when, /Verify/);
});
