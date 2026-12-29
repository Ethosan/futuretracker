// Accounts, rule engine, migration and analytics for the new app.
import test from "node:test";
import assert from "node:assert/strict";
import { payoutEligible, accountMetrics, migrateLegacy, newAccount, rulesFromPreset, phaseOn, cashSummary } from "../src/app/model.js";
import { applyFilters, breakdown, enrich, isGamble, rangeBounds } from "../src/app/analytics.js";
import { FIRM_PRESETS } from "../src/app/presets.js";

const T = (date, netPnl, extra = {}) => ({ id: date + Math.random(), date, netPnl, outcome: netPnl > 0 ? "W" : netPnl < 0 ? "L" : "BE", entryTime: "10:00", ...extra });

test("presets cover all twelve firms with sizes and drawdowns", () => {
  const ids = FIRM_PRESETS.map((f) => f.id);
  for (const id of ["tradeify", "pace", "lucid", "topstep", "apex", "tpt", "mffu", "ftmo", "the5ers", "fundednext", "fundingpips", "breakout"]) assert.ok(ids.includes(id), id);
  for (const f of FIRM_PRESETS) for (const p of f.plans) for (const s of p.sizes) assert.ok(s.size > 0, `${p.id} size`);
});

test("rules from a preset are copied, not referenced", () => {
  const r = rulesFromPreset("pace", "pace-standard", 50000);
  assert.equal(r.eval.start, 50000);
  assert.equal(r.eval.target, 3000);
  assert.equal(r.eval.dd, 2000);
  r.eval.dd = 1;
  assert.equal(rulesFromPreset("pace", "pace-standard", 50000).eval.dd, 2000);
});

test("end of day trailing floor follows the peak and stops at the lock", () => {
  const a = newAccount({ label: "A1", size: 50000, status: "eval", activatedAt: "2026-01-01", rules: { eval: { start: 50000, dd: 2000, ddType: "eod", lockFloor: 50100, target: 3000 }, funded: {} } });
  const trades = [T("2026-01-02", 1000, { account: "A1" }), T("2026-01-03", 1500, { account: "A1" }), T("2026-01-04", -500, { account: "A1" })];
  const m = accountMetrics(a, trades, [], "2026-01-04");
  assert.equal(m.balance, 52000);
  // Peak 52,500 would put the floor at 50,500, but it locks at 50,100.
  assert.equal(m.floor, 50100);
  assert.equal(m.room, 1900);
  assert.equal(m.todayPnl, -500);
  assert.equal(m.tradingDays, 3);
  assert.equal(Math.round(m.consistency), 75);
});

test("a breach and a passed target show as hints", () => {
  const a = newAccount({ label: "B", size: 25000, status: "eval", rules: { eval: { start: 25000, dd: 1000, ddType: "static", target: 1500, minDays: 2 }, funded: {} } });
  assert.ok(accountMetrics(a, [T("2026-02-01", -1000, { account: "B" })]).hints.some((h) => h.kind === "breach"));
  const won = accountMetrics(a, [T("2026-02-01", 700, { account: "B" }), T("2026-02-02", 900, { account: "B" })]);
  assert.ok(won.hints.some((h) => h.kind === "passed"));
});

test("payouts lower a funded balance and count once received", () => {
  const a = newAccount({ id: "f1", label: "F", size: 50000, status: "funded", fundedAt: "2026-03-01", rules: { eval: {}, funded: { start: 50000, dd: 2000, ddType: "eod", lockFloor: 50100 } } });
  const trades = [T("2026-03-02", 3000, { account: "F" })];
  const txns = [
    { accountId: "f1", type: "Payout", amount: 1000, date: "2026-03-05", pending: false },
    { accountId: "f1", type: "Payout", amount: 500, date: "2026-03-06", pending: true },
    { accountId: "f1", type: "Evaluation fee", amount: 150, date: "2026-02-01", pending: false },
  ];
  const m = accountMetrics(a, trades, txns);
  assert.equal(m.balance, 52000);
  assert.equal(m.payouts, 1);
  const c = cashSummary(txns);
  assert.deepEqual([c.spent, c.received, c.pending, c.net], [150, 1000, 500, 850]);
});

test("trades before a phase starts don't count toward it", () => {
  const a = newAccount({ label: "P", size: 50000, status: "funded", activatedAt: "2026-01-01", fundedAt: "2026-01-10", rules: { eval: {}, funded: { start: 50000 } } });
  const m = accountMetrics(a, [T("2026-01-05", 3000, { account: "P" }), T("2026-01-12", 200, { account: "P" })]);
  assert.equal(m.pnl, 200);
  assert.equal(phaseOn(a, "2026-01-05"), "eval");
  assert.equal(phaseOn(a, "2026-01-12"), "funded");
});

test("migration makes one account per label and copies old finance rows once", () => {
  const trades = [T("2026-03-19", 10, { account: "Prop" }), T("2026-03-19", -5, { account: "Live" }), T("2026-03-20", 3, { account: "Prop · TradeSystem · PACE123" })];
  const book = {
    payments: [{ id: "p1", account: "Prop · TradeSystem · PACE123", date: "2026-03-01", kind: "Evaluation fee", cents: 14500, note: "" }],
    history: [{ id: "h1", account: "Prop · TradeSystem · PACE123", date: "2026-03-10", stage: "Funded" }],
  };
  const first = migrateLegacy({ trades, book, existing: [] });
  assert.equal(first.accounts.length, 3);
  const pace = first.accounts.find((a) => a.label.includes("PACE"));
  assert.equal(pace.status, "funded");
  assert.equal(pace.fundedAt, "2026-03-10");
  assert.equal(pace.firm, "pace");
  assert.equal(first.accounts.find((a) => a.label === "Live").status, "live");
  assert.equal(first.txns.length, 1);
  assert.equal(first.txns[0].amount, 145);
  assert.equal(first.txns[0].accountId, pace.id);
  const again = migrateLegacy({ trades, book, existing: [...first.accounts, ...first.txns] });
  assert.equal(again.accounts.length + again.txns.length, 0);
});

test("gamble filter includes, leaves out or keeps only gambles", () => {
  const acc = newAccount({ label: "X", status: "eval" });
  const list = enrich([T("2026-04-01", 50, { account: "X", gamble: "1" }), T("2026-04-01", -20, { account: "X" })], [acc]);
  assert.equal(applyFilters(list, { gamble: "include" }).length, 2);
  assert.equal(applyFilters(list, { gamble: "exclude" }).length, 1);
  assert.ok(applyFilters(list, { gamble: "only" }).every(isGamble));
  assert.equal(applyFilters(list, { accounts: [acc.id] }).length, 2);
  assert.equal(applyFilters(list, { phases: ["funded"] }).length, 0);
});

test("breakdowns group by session, location and confidence", () => {
  const list = enrich(
    [T("2026-04-01", 50, { session: "Asia", location: "Home", conf: 4 }), T("2026-04-02", -20, { session: "NY AM", location: "Camp", conf: 2 }), T("2026-04-03", 30, { session: "Asia", location: "Home", conf: 4 })],
    [],
  );
  const s = breakdown(list, "session");
  assert.equal(s[0].key, "Asia");
  assert.equal(s[0].net, 80);
  assert.equal(breakdown(list, "location").find((r) => r.key === "Camp").n, 1);
  assert.equal(breakdown(list, "confidence").find((r) => r.key === "4 / 5").winRate, 100);
});

test("date ranges", () => {
  const [from] = rangeBounds("7", new Date(2026, 11, 25));
  assert.equal(from, "2026-12-19");
  assert.deepEqual(rangeBounds("all"), [null, null]);
  assert.equal(rangeBounds("ytd", new Date(2026, 5, 1))[0], "2026-01-01");
});

test("evaluation presets use published floors, separate phase targets and funded paths requiring verification", async () => {
  const { brandLogo } = await import("../src/app/marks.js");
  for (const firm of FIRM_PRESETS) {
    assert.ok(brandLogo(firm.id, "test-id").includes(new URL(firm.site).hostname));
    for (const plan of firm.plans.filter(p => p.sizes.some(s => s.funded?.reviewPayout))) {
      assert.ok(plan.sources[0].startsWith("https://"));
      for (const row of plan.sizes) {
        const rules = rulesFromPreset(firm.id, plan.id, row.size);
        if (plan.id === "pace-discipline") {
          assert.deepEqual([rules.eval.target,rules.eval.dd,rules.eval.lockFloor],[null,2000,50000]);
          assert.equal(rules.funded.reviewPayout,true);
          assert.equal(rules.funded.dd,null);
          continue;
        }
        assert.ok(rules.eval.target > 0 && rules.eval.dd > 0);
        assert.ok(rules.funded.dd > 0 && rules.funded.reviewPayout);
        if (rules.eval.ddType === "static") assert.equal(rules.eval.lockFloor, null);
      }
    }
  }
  assert.equal(rulesFromPreset("topstep", "topstep-eval", 50000).eval.lockFloor, 50000);
  assert.equal(rulesFromPreset("apex", "apex-eval", 50000).eval.lockFloor, null);
  assert.equal(rulesFromPreset("ftmo", "ftmo-phase-1", 100000).eval.target, 10000);
  assert.equal(rulesFromPreset("ftmo", "ftmo-phase-2", 100000).eval.target, 5000);
});

test("funded floors use the correct opening balance and update on the last trade", () => {
  function metrics(firm, profit, payouts = []) {
    const plan = firm + "-eval";
    const rules = rulesFromPreset(firm, plan, 50000);
    assert.equal(payoutEligible(rules.funded, 10000, 10), false);
    const account = newAccount({ id: "f", label: "F", status: "funded", firm, plan, rules });
    return accountMetrics(account, [T("2026-12-01", profit, { account: "F" })], payouts);
  }
  assert.equal(metrics("topstep", 1000).floor, -1000);
  const payout = { accountId: "f", type: "Payout", amount: 500, date: "2026-12-02" };
  assert.equal(metrics("topstep", 1000, [payout]).floor, 0);
  assert.equal(metrics("topstep", 1000, [{ ...payout, pending: true }]).floor, -1000);
  assert.equal(metrics("mffu", 2500).floor, 100);
  assert.equal(metrics("tpt", 3000).floor, 50000);
  assert.equal(metrics("apex", 3000).floor, 50100);
});
