import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewPairs } from "../extension/performance.js";
import { fromRecorder } from "../src/closed-trades.js";
import { normalizeTrade, tradeToRow } from "../src/trade.js";

const csv = `symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp
MNQH7,1,2,2,21900,21980,$320.00,12/28/2026 09:31:05,12/28/2026 09:49:07
MESZ6,3,4,1,6020,6012,$(40.00),12/14/2026 10:17:00,12/14/2026 10:12:20`;
const read = text => reviewPairs(text,"Sim 01","America/Chicago","Tradovate");
const [header,long,short] = csv.split("\n");

test("matched fills retain exact execution time and symbol across delivery", () => {
  const {pairs, issues, duplicates} = read([header,long,short,long].join("\n"));
  assert.equal(duplicates,1);
  assert.deepEqual(issues,[]);
  const [a,b] = pairs.map(r => normalizeTrade(tradeToRow(fromRecorder(r).trade)));
  assert.equal(a.instrument,"MNQ");
  assert.equal(a.contract,"MNQH7");
  assert.equal(a.entryAt,"2026-12-28T15:31:05.000Z");
  assert.equal(a.exitAt,"2026-12-28T15:49:07.000Z");
  assert.equal(b.dir,"Short");
  assert.equal(Number(b.entry),6012);
  assert.equal(Number(b.exit),6020);
  assert.equal(Number(b.netPnl),-40);
  assert.equal(fromRecorder(read([header,short,long].join("\n")).pairs[1]).trade.id,a.id);
  assert.equal(fromRecorder({...pairs[0],symbol:"MNQ1!"}),null);
  assert.equal(fromRecorder({...pairs[0],qty:-1}),null);
});

test("ambiguous or missing expiry, DST, tied times and invalid prices stay out", () => {
  for (const row of [long.replace("MNQH7","MNQ"),long.replace("09:31:05","09:49:07"),
    long.replace("21980","-1"),long.replace("12/28/2026 09","11/01/2026 01"),
    long.replace("12/28/2026 09","03/08/2026 02")]) {
    assert.equal(read(header+"\n"+row).issues.length,1);
  }
  assert.throws(()=>read([header,long,long.replace("21980","22000")].join("\n")),/Conflicting/);
  assert.throws(()=>read([header+",account",long+",A",short+",B"].join("\n")),/Multiple/);
  assert.throws(()=>read([header+",currency",long+",EUR"].join("\n")),/USD/);
  assert.throws(()=>read("symbol,price"),/Performance/);
});
