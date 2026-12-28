import assert from "node:assert/strict";
import test from "node:test";
import { reportFor } from "../extension/reports.js";
import { fromRecorder } from "../src/closed-trades.js";

const read=(text,source="FIFO")=>reportFor(text,{name:"Sim01",zone:"America/Chicago",source});
const head="Account,Symbol,Qty,Side,Closing Time,Fill Price,Status,Fill ID";
const a="Sim01,MNQH7,2,Buy,2026-12-28T14:30:01.000Z,20000,Filled,1";
const b="Sim01,MNQH7,1,Buy,2026-12-28T14:30:02.000Z,20002,Filled,2";
const c="Sim01,MNQH7,1,Sell,2026-12-28T14:30:03.000Z,20004,Filled,3";
const d="Sim01,MNQH7,3,Sell,2026-12-28T14:30:04.000Z,20006,Filled,4";
const e="Sim01,MNQH7,1,Buy,2026-12-28T14:30:05.000Z,20003,Filled,5";
test("execution history matches scaled entries, partial exits, a reversal and duplicates",()=>{
  const report=read([head,e,d,c,b,a,c,a.replace("Filled","Rejected")].join("\n"));
  assert.equal(report.duplicates,1);
  assert.deepEqual(report.pairs.map(r=>[r.side,r.qty,r.pnl]),[["Long",1,8],["Long",1,12],["Long",1,8],["Short",1,6]]);
  assert.equal(new Set(report.pairs.map(r=>fromRecorder(r).trade.id)).size,4);
});
test("contracts are isolated across rollovers and point values",()=>{
  const report=read([head,b,c,b.replace("MNQH7","MESM27"),c.replace("MNQH7","MESM27")].join("\r\n").replaceAll(",","\t"));
  assert.deepEqual(report.pairs.map(r=>[r.symbol,r.pnl]),[["MNQH7",4],["MESM27",10]]);
  assert.throws(()=>read([head,b,c.replace("MNQH7","MNQM7")].join("\n")),/flat/);
});
test("mixed accounts, ambiguous timestamps, partial statuses and non-contract symbols stop import",()=>{
  for (const altered of [c.replace("Sim01","Sim02"),c.replace("03.000","02.000"),c.replace("Filled","Partial"),c.replace("MNQH7","MNQ1!"),c.replace("03.000","99.000")])
    assert.throws(()=>read([head,b,altered].join("\n")));
  assert.throws(()=>read([head,b,c,b.replace("20002","20003")].join("\n")),/Ambiguous/);
});
test("ProjectX offsets override device zone and unique trade IDs prevent duplicates",()=>{
  const header="Id,ContractName,EnteredAt,ExitedAt,EntryPrice,ExitPrice,Fees,PnL,Size,Type,TradeDay";
  const row="123,MNQH7,12/28/2026 09:31:05 -05:00,12/28/2026 09:32:05 -05:00,21000,21010,1.24,20,1,Long,12/28/2026";
  const report=read([header,row,row].join("\n"),"ProjectX");
  assert.equal(report.duplicates,1);
  const trade=fromRecorder(report.pairs[0]).trade;
  assert.equal(trade.entryAt,"2026-12-28T14:31:05.000Z");
  assert.equal(trade.netPnl,20);
  assert.match(trade.notes,/1.24/);
  assert.throws(()=>read([header,row,row.replace(",20,",",10,")].join("\n"),"ProjectX"),/Conflicting/);
});
test("generic closed reports accept delimiters and directional aliases",()=>{
  const csv="Ticket;Ticker;Direction;Volume;OpenPrice;ClosePrice;OpenTime;CloseTime;Profit\nA-1;MNQ 03-27;Short;1;21000;21010;2026-12-28 10:01:00;2026-12-28 10:02:00;($20.00)";
  const trade=fromRecorder(read(csv,"Closed").pairs[0]).trade;
  assert.equal(trade.contract,"MNQH27");
  assert.equal(trade.netPnl,-20);
  assert.equal(trade.dir,"Short");
});
test("watched executions wait until flat, then queue once",async()=>{
  const {folderSession}=await import("../extension/reports.js");
  const files=[],queued=[];
  const watcher=folderSession({values:()=>files.values()},{name:"Sim01",source:"FIFO",zone:"UTC"},async rows=>queued.push(...rows));
  await watcher.poll();
  let body=[head,b].join("\n").replaceAll(",","\t");
  files.push({name:"executions.tsv",kind:"file",getFile:async()=>({lastModified:1,size:body.length,text:async()=>body})});
  await watcher.poll();assert.equal((await watcher.poll()).waiting,1);
  assert.equal(queued.length,0);
  body+="\n"+c.replaceAll(",","\t");
  await watcher.poll();await watcher.poll();await watcher.poll();
  assert.equal(queued.length,1);
});
test("broker timestamp without offset rejects DST gaps and folds",()=>{
  for(const time of ["03/08/2026 02:05:06","11/01/2026 01:05:06"])
    assert.throws(()=>read([head,b.replace("2026-12-28T14:30:02.000Z",time),c].join("\n")),/timestamp/);
});
test("identical anonymous fills cannot be safely distinguished",()=>{
  const csv=[head,b,b,c,c].map(row=>row.slice(0,row.lastIndexOf(","))).join("\n");
  assert.throws(()=>read(csv),/Ambiguous/);
});
