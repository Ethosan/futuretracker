import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTradeText } from "../src/app/scan.js";

test("reads a Tradovate fill pair", () => {
  const r = parseTradeText(`MNQH6  Buy 2 @ 21,450.25  09:31:04 AM\nMNQH6 Sell 2 @ 21,472.75 09:44:10 AM\nRealized P&L $90.00\n12/24/2026`);
  assert.equal(r.instrument, "MNQ");
  assert.equal(r.contract, "MNQH6");
  assert.equal(r.dir, "Long");
  assert.equal(r.contracts, 2);
  assert.equal(r.entry, 21450.25);
  assert.equal(r.exit, 21472.75);
  assert.equal(r.netPnl, 90);
  assert.equal(r.entryTime, "09:31");
  assert.equal(r.exitTime, "09:44");
  assert.equal(r.date, "2026-12-24");
});

test("conflicting expiries in a screenshot stay unresolved", () => {
  assert.equal(parseTradeText("MNQH7 Buy 1 @ 21450 MNQM7 Sell 1 @ 21455").contract, "");
});

test("reads a short with a loss in brackets", () => {
  const r = parseTradeText(`ESZ6 SHORT Qty 1 Entry 6012.50 Exit 6016.00 P/L ($175.00) 14:02 14:09`);
  assert.equal(r.instrument, "ES");
  assert.equal(r.dir, "Short");
  assert.equal(r.contracts, 1);
  assert.equal(r.entry, 6012.5);
  assert.equal(r.exit, 6016);
  assert.equal(r.netPnl, -175);
  assert.equal(r.entryTime, "14:02");
});

test("tells MGC from GC and MNQ from NQ", () => {
  assert.equal(parseTradeText("MGCG7 sold 3 @ 2650.4").instrument, "MGC");
  assert.equal(parseTradeText("NQ MAR26 bought").instrument, "NQ");
});

test("says when a picture is not a trade", () => {
  assert.ok(parseTradeText("Happy holidays from the team").found < 2);
});
