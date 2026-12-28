import test from "node:test";
import assert from "node:assert/strict";
import { parseExecution, sameExecution } from "../src/app/execution.js";

const sample = `Execution intelligence
Favorable excursion · MFE
3.125 pts
Execution
Date / time
Entry Oct 21, 2025, 9:30:12 AM EDT
Symbol
MNQ
Direction
SHORT
Quantity
2
Entry
21000.125
Exit
21002.25
Stop
—
P&L
−$10.00`;
test("Execution preserves averages and reported results across time zones",()=>{
  const t=parseExecution(sample+"\n09:30:12 → 09:32:10 ET","Test");
  assert.equal(new Date(t.entryAt).toISOString(),"2025-10-21T13:30:12.000Z");
  assert.equal(Date.parse(t.exitAt)-Date.parse(t.entryAt),118000);
  assert.equal(t.netPnl,-10);
  assert.equal(t.entry,"21000.125");
  assert.equal(t.stop,"");
  assert.match(t.notes,/3.125 pts/);
  assert.ok(sameExecution(t,parseExecution(sample,"Test")));
  assert.ok(!sameExecution(t,parseExecution(sample,"Other")));
  assert.equal(parseExecution(sample,"Test").exitTime,"");
});
test("Execution rejects mixed trades, invalid time zones and missing prices",()=>{
  for(const text of [sample+"\n"+sample,sample.replace("EDT","EST"),sample.replace("21002.25","—"),sample+"\n09:31:12 → 09:32:10 ET"])
    assert.throws(()=>parseExecution(text,"Test"));
});
