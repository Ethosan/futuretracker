import test from "node:test";
import assert from "node:assert/strict";
import { cashFlow, forStage, stageAt, validateBook } from "../src/ledger.js";

test("stage changes preserve past trades and apply independently per account", () => {
  const history = [
    { account: "A", stage: "Funded", date: "2026-05-02" },
    { account: "A", stage: "Evaluation", date: "0001-01-01" },
  ];
  const rows = [
    { account: "A", date: "2026-05-01" },
    { account: "A", date: "2026-05-02" },
    { account: "B", date: "2026-05-03" },
  ];
  assert.deepEqual(forStage(rows, history, "Evaluation"), [rows[0]]);
  assert.deepEqual(forStage(rows, history, "Funded"), [rows[1]]);
  assert.deepEqual(forStage(rows, history, "Unclassified"), [rows[2]]);
  assert.equal(stageAt({ account: "Paper · TradingView · 1" }, []), "Practice");
  assert.equal(stageAt({ account: "Live" }, []), "Live");
});
test("payouts, refunds and fees combine in integer cents by month", () => {
  const payments = [
    ["Payout", 85000, "2026-02-01"],
    ["Evaluation fee", 4995, "2026-01-25"],
    ["Refund", 125, "2026-01-31"],
    ["Reset fee", 2900, "2026-02-02"],
  ].map(([kind, cents, date], i) => ({
    kind,
    cents,
    date,
    id: String(i),
    note: "",
    account: "A",
  }));
  const book = validateBook({ payments, history: [] });
  assert.deepEqual(cashFlow(book.payments), {
    received: 85125,
    spent: 7895,
    net: 77230,
    months: [
      ["2026-01", -4870],
      ["2026-02", 82100],
    ],
  });
  assert.throws(() =>
    validateBook({ payments: [...payments, payments[0]], history: [] }),
  );
  for (const patch of [
    { date: "2026-02-30" },
    { kind: "<script>" },
    { cents: -1 },
    { cents: 0.05 },
  ])
    assert.throws(() =>
      validateBook({ payments: [{ ...payments[0], ...patch }], history: [] }),
    );
});
