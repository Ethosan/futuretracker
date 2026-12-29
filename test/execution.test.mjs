import test from "node:test";
import assert from "node:assert/strict";
import { guidePlan } from "../src/app/guide.js";
import { parseExecution, sameExecution, parseTradePaste, newExecutions } from "../src/app/execution.js";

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

test("Recorder supplements a single close, preserves manual edits and never repeats a reviewed trade",()=>{
  const page="Exit Oct 21, 2025, 9:32 AM EDT MNQ 2 qty short loss -$10.00";
  const copy=sample+"\nAdverse excursion · MAE\n1.50 pts\n09:30:12 → 09:32:10 ET";
  const first=guidePlan(page,"Test",[]);
  const old={...first.create[0],notes:"My notes",strat:"Breakout"};
  const plan=guidePlan(copy,"Test",[old]);
  assert.equal(plan.create.length,0);
  const [updated]=plan.update;
  assert.equal(updated.id,old.id);
  assert.equal(updated.strat,old.strat);
  assert.match(updated.notes,/My notes/);
  assert.equal(updated.entry,"21000.125");
  assert.deepEqual(guidePlan(page,"Test",[updated]).rows[0].missing,[]);
  assert.equal(guidePlan(copy,"Test",[updated]).update.length,0);
  assert.equal(guidePlan(copy,"Test",[old,{...old,id:"copy"}]).rows[0].state,"Check match");
  assert.equal(guidePlan(copy,"Test",[{...old,entry:999}]).update.length,0);
});

test("Trades page counts parent positions once, keeps reported net and leaves entry unknown",()=>{
  const text=`Calendar
Example 50K
 | demo42
Funded
Exit Oct 21, 1:05 PM EDT
MNQ2
2 qty
long — win $15.00
Review
Exit Oct 21, 1:05 PM EDT Leg 1 long 1 qty · exit 21000 win $10.00
Exit Oct 21, 1:01 PM EDT Leg 2 long 1 qty · exit 21005 win $5.00
Replay whole trade
Open trade
Exit Oct 21, 12:10 PM EDT MNQ3 3 qty short loss -$5.25
Showing 1–2 of 8 trades`;
  const parse=(s,account="Destination")=>parseTradePaste(s,account,Date.UTC(2025,10,1));
  const {trades,source}=parse(text);
  assert.equal(source,"Example 50K | demo42");
  assert.deepEqual(trades.map(t=>[t.instrument,t.contracts,t.netPnl]),[["MNQ",2,15],["MNQ",3,-5.25]]);
  assert.ok(trades.every(t=>!t.entry && !t.entryTime && !t.entryAt && t.exitAt && t.account==="Destination"));
  assert.equal(newExecutions(trades,parse(text).trades).length,0);
  assert.equal(newExecutions(trades,parse(text,"Other").trades).length,2);
  assert.equal(newExecutions(trades,[{...trades[0],id:"manual",exitTime:trades[0].exitTime+":12"}]).length,1);
  assert.throws(()=>parse(text.replace("1–2","1–3")));
  assert.throws(()=>parse(text.replace("MNQ3","UNKNOWN")));
});
