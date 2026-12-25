// Bugs and fixed-in-place values found in the 0.7.2 audit.
process.env.TZ = "Asia/Singapore";
import test from "node:test";
import assert from "node:assert/strict";
import { sessionDay, setDayMode, tradingDayOf, momentIn, cmeClosed, nyseClosed, isTradingDay } from "../src/app/market.js";
import { rulesFromPreset, rulesFor, payoutPctFrom, payoutFigures, payoutEligible, accountFromLabel, accountMetrics, newAccount, blankRules } from "../src/app/model.js";
import { alertsFor, ALERT_DEFAULTS } from "../src/app/alert-rules.js";

test("a trading day runs 6 PM to 5 PM New York, so early hours in Singapore count toward the New York day", () => {
  setDayMode("session");
  // 01:30 Wed Dec 23 in Singapore is 12:30 PM Tue Dec 22 in New York.
  assert.equal(sessionDay(new Date("2026-12-23T01:30:00+08:00")), "2026-12-22");
  // 07:30 SGT Wed = 6:30 PM Tue NY: the new session has started, so it's Wednesday's day.
  assert.equal(sessionDay(new Date("2026-12-23T07:30:00+08:00")), "2026-12-23");
  assert.equal(tradingDayOf("2026-12-23", "01:30"), "2026-12-22");
  // A time read back inside its trading day lands on the same moment.
  assert.equal(momentIn("2026-12-22", "01:30").toISOString(), new Date("2026-12-23T01:30:00+08:00").toISOString());
  assert.equal(momentIn("2026-12-22", "22:30").toISOString(), new Date("2026-12-22T22:30:00+08:00").toISOString());
  setDayMode("device");
  assert.equal(tradingDayOf("2026-12-23", "01:30"), "2026-12-23");
  setDayMode("session");
});

test("market holidays come from their rules, so the calendar never runs out", () => {
  for (const d of ["2026-04-03", "2026-12-25", "2027-03-26", "2027-12-24", "2028-04-14", "2031-12-25"]) assert.ok(cmeClosed(d), d);
  for (const d of ["2026-11-26", "2027-07-05", "2029-01-15", "2030-05-27"]) assert.ok(nyseClosed(d), d);
  assert.equal(cmeClosed("2026-11-26"), false); // futures trade on Thanksgiving (short day)
  assert.equal(cmeClosed("2027-12-31"), false); // New Year's Day 2028 is a Saturday, so Dec 31 stays open
  assert.equal(isTradingDay("2030-12-25"), false);
});

test("evaluations that never lock keep trailing; funded accounts lock at start + $100", () => {
  const sel = rulesFromPreset("tradeify", "tradeify-select-40", 50000);
  assert.equal(sel.eval.lockFloor, null);
  assert.equal(sel.funded.lockFloor, 50100);
  const lucid = rulesFromPreset("lucid", "lucid-flex", 50000);
  assert.equal(lucid.eval.lockFloor, 50100);
  const miami = rulesFromPreset("tradeify", "tradeify-miami-v3", 25000);
  assert.equal(miami.eval.lockFloor, null); // static drawdown never trails
  // An account saved with the old copy is read with the fix; one you typed yourself stays as it is.
  const old = newAccount({ firm: "tradeify", plan: "tradeify-select-40", size: 50000, status: "eval", rules: { eval: { ...sel.eval, lockFloor: 50100 }, funded: sel.funded } });
  assert.equal(rulesFor(old, "eval").lockFloor, null);
  const mine = newAccount({ firm: "tradeify", plan: "tradeify-select-40", size: 50000, status: "eval", rules: { eval: { ...sel.eval, lockFloor: 50500 }, funded: sel.funded } });
  assert.equal(rulesFor(mine, "eval").lockFloor, 50500);
});

test("the trailing floor keeps moving up in an evaluation that never locks", () => {
  const a = newAccount({ firm: "tradeify", plan: "tradeify-select-40", size: 50000, status: "eval", label: "E1", activatedAt: "2026-12-01", rules: rulesFromPreset("tradeify", "tradeify-select-40", 50000) });
  const trades = [["2026-12-01", 1500], ["2026-12-02", 1500]].map(([date, netPnl], i) => ({ id: "e" + i, date, account: "E1", netPnl }));
  const m = accountMetrics(a, trades, [], "2026-12-03");
  assert.equal(m.floor, 51000); // peak $53,000 less $2,000, not stopped at $50,100
});

test("payouts use the plan's percent of profit, cap the request, then apply the split", () => {
  assert.equal(payoutPctFrom("payout every 5 winning days; up to 50% of total profit, cap $2,500/payout"), 50);
  assert.equal(payoutPctFrom("Payout every 3 days; min payout $500"), null);
  const r = { payoutPct: 50, payoutCap: 2500, split: "90/10", minPayout: 250, minDays: 5 };
  assert.deepEqual(payoutFigures(r, 8000), { gross: 2500, net: 2250, pct: 0.5 });
  assert.equal(payoutEligible(r, 400, 5), false); // half of $400 is under the $250 minimum
  assert.equal(payoutEligible(r, 600, 5), true);
  assert.equal(payoutEligible(r, 600, 4), false);
  // A plan with a minimum payout but no day count (Gauntlet) can be ready too.
  assert.equal(payoutEligible({ minPayout: 500, payoutCap: 1500 }, 700, 0), true);
  assert.equal(payoutEligible({}, 700, 9), false);
  // Existing funded accounts pick up the percent from the library.
  const a = newAccount({ firm: "tradeify", plan: "tradeify-select-40", size: 50000, status: "funded", rules: { eval: blankRules(50000), funded: { ...rulesFromPreset("tradeify", "tradeify-select-40", 50000).funded, payoutPct: undefined } } });
  assert.equal(rulesFor(a, "funded").payoutPct, 50);
});

test("an account set up from a name with no size isn't guessed as 50K", () => {
  const a = accountFromLabel("vega · Pace Flex C40 | 12f45b", "12f45b");
  assert.equal(a.size, 0);
  const b = accountFromLabel("vega · Pace Flex C40 50K | 12f45c", "12f45c");
  assert.equal(b.size, 50000);
});

test("consistency alerts only for plans with a consistency rule, never later than the firm's cap", () => {
  const a = newAccount({ status: "funded", label: "F" });
  const base = { phase: "funded", trades: 4, tradingDays: 4, consistency: 32, dll: null, hints: [], roomPct: 1, room: 1000 };
  assert.equal(alertsFor(a, { ...base, consistencyLimit: null }, ALERT_DEFAULTS).some((x) => x.kind === "consistency"), false);
  assert.equal(alertsFor(a, { ...base, consistencyLimit: 30 }, ALERT_DEFAULTS).some((x) => x.kind === "consistency"), true);
});

import { onTradingDay } from "../src/import-history.js";
import { backdateAutoAccounts } from "../src/app/model.js";

test("imported past trades land on their trading day and keep their exact time", () => {
  setDayMode("session");
  const t = onTradingDay({ id: "h1", date: "2026-11-18", exitTime: "02:15", netPnl: 100 });
  assert.equal(t.date, "2026-11-17");
  assert.equal(new Date(t.exitAt).toISOString(), new Date("2026-11-18T02:15:00+08:00").toISOString());
});

test("accounts the app set up move their start back when older trades are imported", () => {
  const a = newAccount({ label: "PACE-1", autoCreated: true, activatedAt: "2026-12-20", purchasedAt: "2026-12-20" });
  const typed = newAccount({ label: "PACE-2", autoCreated: true, activatedAt: "2026-12-20", purchasedAt: "2026-12-01" });
  const trades = [{ account: "PACE-1", date: "2026-11-03" }, { account: "PACE-1", date: "2026-12-21" }, { account: "PACE-2", date: "2026-11-03" }];
  const out = backdateAutoAccounts([a, typed], trades);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].activatedAt, out[0].purchasedAt], ["2026-11-03", "2026-11-03"]);
});
