// Automatic account setup from platform names, plan adherence, time and weekly analytics.
import test from "node:test";
import assert from "node:assert/strict";
import { parseAccountLabel, accountFromLabel, migrateLegacy, INCOME } from "../src/app/model.js";
import { adherenceOf, isReviewed, heatmap, beyond, weeks, weekOf, cashByMonth, breakdown } from "../src/app/analytics.js";

const T = (date, netPnl, extra = {}) => ({ id: date + Math.random(), date, netPnl, outcome: netPnl > 0 ? "W" : netPnl < 0 ? "L" : "BE", entryTime: "10:00", ...extra });

test("TradeSystem account names become firm, plan, size and nickname", () => {
  const p = parseAccountLabel("vega · Pace Flex C40 50K | 12f45b");
  assert.deepEqual([p.firm, p.planId, p.size, p.nickname, p.id, p.status], ["pace", "pace-flex-c40", 50000, "vega", "12f45b", "eval"]);
  assert.equal(parseAccountLabel("zeta · Pace Practice 100K | 265f5b").firm, "paper");
  assert.equal(parseAccountLabel("Tradeify Lightning 25K").status, "funded");
  assert.equal(parseAccountLabel("Tradeify Select 30 100K").planId, "tradeify-select-30");
  assert.equal(parseAccountLabel("Lucid Flex 100K").planId, "lucid-flex");
  assert.equal(parseAccountLabel("12f45b").recognised, false);
});

test("an account built from a name carries the plan's rules but no guessed price paid", () => {
  const a = accountFromLabel("vega · Pace Flex C40 50K | 12f45b", "12f45b");
  assert.equal(a.label, "12f45b");
  assert.equal(a.nickname, "Vega");
  assert.equal(a.rules.eval.target, 3000);
  assert.equal(a.cost, null);
  assert.ok(a.rules.price > 0);
  assert.equal(a.autoCreated, true);
  assert.equal(accountFromLabel("12f45b", "12f45b"), null);
});

test("migration reads plan names in old labels", () => {
  const { accounts } = migrateLegacy({ trades: [T("2026-03-02", 50, { account: "Tradeify Select 50K" }), T("2026-03-02", 10, { account: "Prop" })], book: null, existing: [] });
  const tfy = accounts.find((a) => a.label === "Tradeify Select 50K");
  assert.equal(tfy.plan, "tradeify-select-40");
  assert.equal(tfy.purchasedAt, "2026-03-02");
  assert.ok(accounts.find((a) => a.label === "Prop"));
});

test("gambles and Broke rules count as off plan", () => {
  assert.equal(adherenceOf({ gamble: "1" }), "broke");
  assert.equal(adherenceOf({ mistake: "FOMO entry | Broke rules" }), "broke");
  assert.equal(adherenceOf({ adherence: "followed" }), "followed");
  assert.equal(adherenceOf({}), "");
  assert.equal(isReviewed({ grade: "A" }), true);
  assert.equal(isReviewed({ mistake: "None" }), false);
  assert.deepEqual(breakdown([T("2026-03-02", 5, { adherence: "followed" }), T("2026-03-02", -5, { gamble: "1" })], "adherence").map((r) => r.key).sort(), ["Broke plan", "Followed plan"]);
});

test("heat map groups by weekday and hour and finds the best window", () => {
  const list = [T("2026-03-02", 100), T("2026-03-02", 50), T("2026-03-03", -80, { entryTime: "14:05" }), T("2026-03-03", -20, { entryTime: "14:40" })];
  const h = heatmap(list);
  assert.equal(h.cells.get("Mon|10").n, 2);
  assert.equal(h.best[0].day, "Mon");
  assert.equal(h.worst[0].hour, 14);
});

test("behind the result: best day share, without best trade and drawdown", () => {
  const list = [T("2026-03-02", 300), T("2026-03-03", -200), T("2026-03-04", 100)];
  const b = beyond(list);
  assert.equal(Math.round(b.bestDayShare * 100), 150);
  assert.equal(b.withoutBest, -100);
  assert.equal(b.maxDd, 200);
  assert.equal(b.inDrawdown, true);
  assert.equal(b.drawdownNow, 100);
});

test("weeks start on Monday and add up", () => {
  assert.equal(weekOf("2026-03-08"), "2026-03-02");
  const w = weeks([T("2026-03-02", 10), T("2026-03-08", 20), T("2026-03-09", -5, { gamble: "1" })]);
  assert.equal(w[0].week, "2026-03-09");
  assert.equal(w[1].net, 30);
  assert.equal(w[0].gambles, 1);
});

test("cash by month splits money in and out and skips pending payouts", () => {
  const rows = cashByMonth(
    [
      { date: "2026-12-03", type: "Payout", amount: 500 },
      { date: "2026-12-04", type: "Evaluation fee", amount: 100 },
      { date: "2026-12-05", type: "Payout", amount: 900, pending: true },
    ],
    INCOME,
    new Date("2026-12-20T12:00"),
  );
  assert.equal(rows.length, 12);
  assert.deepEqual([rows.at(-1).income, rows.at(-1).spend], [500, 100]);
});
