// Market clock, rule warnings, payout progress and money by firm for the home page.
import test from "node:test";
import assert from "node:assert/strict";
import { futuresStatus, nySession, span } from "../src/app/market.js";
import { ruleWarnings, payoutProgress, moneyByFirm, newAccount } from "../src/app/model.js";

test("futures hours, the daily break, weekends and holidays", () => {
  assert.equal(futuresStatus(new Date("2026-12-28T15:00:00Z")).state, "open");
  assert.equal(futuresStatus(new Date("2026-12-28T22:30:00Z")).state, "break");
  assert.equal(futuresStatus(new Date("2026-12-26T12:00:00Z")).state, "closed");
  assert.equal(futuresStatus(new Date("2026-12-25T05:30:00Z")).label, "Futures closed for the holiday");
  assert.equal(futuresStatus(new Date("2026-12-27T23:30:00Z")).state, "open");
});

test("New York countdown skips weekends and holidays and follows daylight saving", () => {
  assert.equal(nySession(new Date("2026-12-25T05:30:00Z")).until.toISOString(), "2026-12-28T14:30:00.000Z");
  const s = nySession(new Date("2026-12-28T15:00:00Z"));
  assert.equal(s.open, true);
  assert.equal(s.until.toISOString(), "2026-12-28T21:00:00.000Z");
  assert.equal(nySession(new Date("2026-03-09T13:00:00Z")).until.toISOString(), "2026-03-09T13:30:00.000Z");
  assert.equal(nySession(new Date("2026-12-31T21:30:00Z")).until.toISOString(), "2027-01-04T14:30:00.000Z");
  assert.equal(span(125 * 60000), "2h 05m");
  assert.equal(span(3 * 86400000 + 9 * 3600000), "3d 9h");
});

test("warnings near the floor, the daily limit and the consistency cap", () => {
  const a = newAccount({ status: "eval" });
  const w = ruleWarnings(a, { room: 300, roomPct: 0.15, trades: 4, dll: 1000, todayPnl: -800, dllRoom: 200, consistencyLimit: 40, consistency: 38, tradingDays: 3 });
  assert.deepEqual(w.map((x) => x.kind), ["floor", "dll", "consistency"]);
  assert.equal(w[1].text, "$200 daily loss left");
  assert.equal(ruleWarnings(a, { room: 1800, roomPct: 0.9, trades: 4, dll: 1000, todayPnl: 50, dllRoom: 1000 }).length, 0);
  assert.equal(ruleWarnings({ ...a, status: "pending" }, { room: 0, roomPct: 0, trades: 1 }).length, 0);
});

test("payout progress takes the slower of days and profit", () => {
  assert.equal(payoutProgress({ phase: "funded", minDays: 5, winDays: 4, cyclePnl: 100, rules: { minPayout: 500 } }), 0.2);
  assert.equal(payoutProgress({ phase: "funded", minDays: 5, winDays: 5, cyclePnl: 900, rules: { minPayout: 500 } }), 1);
  assert.equal(payoutProgress({ phase: "eval" }), null);
});

test("money in and out by firm, with pending payouts apart", () => {
  const t = newAccount({ firm: "tradeify", firmName: "Tradeify" });
  const p = newAccount({ firm: "pace", firmName: "Pace Futures" });
  const { rows, total } = moneyByFirm(
    [t, p, newAccount({ firm: "personal", firmName: "Personal" })],
    [
      { accountId: t.id, type: "Evaluation fee", amount: 100 },
      { accountId: t.id, type: "Payout", amount: 900 },
      { accountId: p.id, type: "Reset fee", amount: 80 },
      { accountId: p.id, type: "Payout", amount: 500, pending: true },
    ],
  );
  assert.deepEqual([total.in, total.out, total.net, total.pending, total.accounts], [900, 180, 720, 500, 2]);
  assert.equal(rows.find((r) => r.firm === "Tradeify").net, 800);
  assert.equal(rows.find((r) => r.firm === "Pace Futures").pending, 500);
});
