import test from "node:test";
import assert from "node:assert/strict";
import { pickerModel } from "../src/app/pick-model.js";

const acc = (o) => ({ status: "funded", firm: "other", ...o });

test("the picker groups accounts by firm, and numbers look-alikes inside a firm", () => {
  const firms = pickerModel([
    acc({ label: "TDY-0001", firm: "tradeify", firmName: "Tradeify", size: 50000, planName: "Select" }),
    acc({ label: "TDY-0004", firm: "tradeify", firmName: "Tradeify", size: 50000, planName: "Select" }),
    acc({ label: "APX-77", firm: "apex", firmName: "Apex", size: 100000, planName: "PA", nickname: "Big one" }),
  ]);
  assert.deepEqual(firms.map((f) => f.name), ["Tradeify", "Apex"]);
  assert.deepEqual(firms[0].rows.map((r) => r.name), ["50K Select #0001", "50K Select #0004"]);
  assert.equal(firms[1].rows[0].name, "Big one");
  assert.ok(firms[1].rows[0].find.includes("apx-77"));
});

test("type and size filters only come from what the firm has", () => {
  const [f] = pickerModel([
    acc({ label: "A1", firmName: "Lucid", size: 25000, planName: "Flex" }),
    acc({ label: "A2", firmName: "Lucid", size: 50000, planName: "Pro" }),
  ]);
  assert.deepEqual(f.types, ["Flex", "Pro"]);
  assert.deepEqual(f.sizes, ["25K", "50K"]);
});

test("sizes are listed smallest first", () => {
  const [f] = pickerModel([
    acc({ label: "B1", firmName: "Pace", size: 50000 }),
    acc({ label: "B2", firmName: "Pace", size: 150000 }),
    acc({ label: "B3", firmName: "Pace", size: 25000 }),
  ]);
  assert.deepEqual(f.sizes, ["25K", "50K", "150K"]);
});
