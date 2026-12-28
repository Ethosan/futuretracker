import test from "node:test";
import assert from "node:assert/strict";
import { reportFor,folderSession } from "../extension/reports.js";
import { fromRecorder,fromTradingView } from "../src/closed-trades.js";

const config={name:"Sim101",source:"Tradovate",zone:"America/Chicago"};
const report="symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp\nMNQH7,1,2,2,21900,21980,$320.00,12/28/2026 09:31:05,12/28/2026 09:49:07";
const paper='Time,Realized P&L (value),Realized P&L (currency),Action\n2026-12-17 13:15:03,"$ (100.00)",USD,"Close long position for symbol CME_MINI:MNQZ6 at price 27000.00 for 2 units. Position AVG Price was 27025.0000, currency: USD"';
test("TradingView paper reports match legacy IDs and preserve contract and exit seconds",()=>{
  const r=reportFor(paper,{...config,source:"TradingView"}).pairs[0];
  const trade=fromRecorder(r).trade;
  assert.equal(trade.id,fromTradingView(paper,config.name).trades[0].id);
  assert.equal(trade.contract,"MNQZ6");
  assert.equal(trade.netPnl,-100);
  assert.equal(new Date(trade.exitAt).getSeconds(),3);
  assert.equal(fromRecorder({...r,action:"invalid"}),null);
});
test("NinjaTrader short closes retain price, quantity and exact expiry",()=>{
  const text="Instrument,Account,Market pos.,Qty,Entry price,Exit price,Entry time,Exit time,Profit\nMNQ 03-27,Sim101,Short,2,21500,21525,12/28/2026 9:02:05 AM,12/28/2026 9:03:05 AM,($100.00)";
  const read=text=>reportFor(text,{...config,source:"NinjaTrader"});
  const row=read(text).pairs[0];
  const t=fromRecorder(row).trade;
  assert.equal(t.contract,"MNQH27");
  assert.equal(t.dir,"Short");
  assert.equal(t.entry,21500);
  assert.equal(t.exit,21525);
  assert.equal(t.netPnl,-100);
  assert.throws(()=>read(text.replace("Sim101","Another")),/account/);
  assert.equal(read(text.replace("9:03","9:02")).issues.length,1);
});
test("folder starts at current files, debounces changes, deduplicates overlapping reports and stops",async()=>{
  const files=new Map();
  const dir={values:()=>files.values()};
  const set=(name,body,lastModified=1)=>files.set(name,{kind:"file",name,getFile:async()=>({lastModified,size:body.length,text:async()=>body})});
  const saved=[];
  const watch=folderSession(dir,config,async rows=>{saved.push(...rows);return rows.length});
  set("existing.csv",report);
  await watch.poll(); await watch.poll();
  assert.equal(saved.length,0);
  set("new.csv","unfinished");
  await watch.poll();
  set("new.csv",report,2);
  await watch.poll();
  assert.equal(saved.length,0);
  assert.equal((await watch.poll()).total,1);
  set("next.csv",report+"\n"+report.split("\n")[1].replace(",1,2,",",1,3,"));
  await watch.poll();await watch.poll();
  assert.equal(saved.length,2);
  assert.equal(saved[1].sellId,"3");
  set("conflict.csv",report.replace("$320","$300"));
  await watch.poll();
  await assert.rejects(watch.poll(),/Conflicting/);
  watch.stop();
  assert.equal(await watch.poll(),undefined);
});
import {connect} from "../scripts/tradovate-capture.mjs";
test("read-only Tradovate companion isolates owner and active matched fills by contract",async()=>{
  const pair={positionId:7,buyFillId:10,sellFillId:12,qty:1,buyPrice:20000,sellPrice:20010,active:true};
  const data={
    "account/list":[{name:"Sim101",id:5}],
    "position/list":[{accountId:5,id:7,contractId:9},{accountId:6,id:8,contractId:9}],
    "fill/list":[{id:10,action:"Buy",qty:2,price:20000,timestamp:"2026-12-28T14:30:00Z"},
      {id:12,action:"Sell",qty:1,price:20010,timestamp:"2026-12-28T14:33:00Z"},
      {id:13,action:"Sell",qty:1,price:20005,timestamp:"2026-12-28T14:34:00Z"}].map(f=>({...f,contractId:9,active:true})),
    "fillPair/list":[pair,{...pair,sellFillId:13,sellPrice:20005},{...pair,positionId:8,buyFillId:11},{...pair,active:false},{...pair,sellFillId:14}],
    "contract/item?id=9":{name:"MNQH7",id:9},
  };
  const poll=connect({environment:"demo",account:config.name,token:"fixture"},async(url,opts)=>{
    assert.ok(url.startsWith("https://demo.tradovateapi.com/v1/"));
    assert.equal(opts.method,"GET");
    assert.equal(opts.redirect,"error");
    return Response.json(data[url.split("/v1/")[1]]);
  });
  const {csv,skipped}=await poll();
  assert.equal(skipped,1);
  const rows=reportFor(csv,{...config,zone:"UTC"}).pairs;
  assert.deepEqual(rows.map(r=>r.pnl),[20,10]);
  assert.equal(fromRecorder(rows[0]).trade.contract,"MNQH7");
  data["account/list"][0].id=6;
  await assert.rejects(poll(),/changed/);
});

test("changed reports for a different account never enter the queue",async()=>{
  const files=[];
  const session=folderSession({values:()=>files.values()},config,()=>assert.fail("queued"));
  await session.poll();
  const text=report.replace("symbol","account,symbol").replace("MNQH7","Other,MNQH7");
  files.push({kind:"file",name:"other.csv",getFile:async()=>({lastModified:1,size:text.length,text:async()=>text})});
  await session.poll();
  await assert.rejects(session.poll(),/does not match/);
});
test("stopping while reading a report cancels the pending import",async()=>{
  const files=[];
  const session=folderSession({values:()=>files.values()},config,()=>assert.fail("queued"));
  await session.poll();
  files.push({kind:"file",name:"late.csv",getFile:async()=>({lastModified:1,size:80,text:async()=>{session.stop();return report}})});
  await session.poll();
  await session.poll();
});
import {detectReport} from "../extension/reports.js";
test("detect report fields without guessing account or local timezone",()=>{
  assert.deepEqual(detectReport(report),{source:"Tradovate",name:"",utc:false});
  assert.equal(detectReport(paper).source,"TradingView");
  assert.deepEqual(detectReport("Id,Account,ContractName,Type,EnteredAt,ExitedAt\n1,Sim199,MNQH7,Long,2026-12-23T02:00:00Z,2026-12-23T02:30:00Z"),{source:"ProjectX",name:"Sim199",utc:true});
  assert.equal(detectReport("Instrument,Market position,Entry price,Exit price,Profit").source,"NinjaTrader");
  assert.equal(detectReport("Side;Fill Price;Closing Time").source,"FIFO");
  assert.equal(detectReport("Side\tEntryPrice\tExitPrice").source,"Closed");
  assert.throws(()=>detectReport("Account,Symbol\nOne,MNQ\nTwo,ES"),/several/);
});
test("saved folder resumes with changed reports only",async()=>{
  const files=[];
  const dir={values:()=>files.values()};
  const add=name=>files.push({kind:"file",name,getFile:async()=>({size:report.length,lastModified:1,text:async()=>report})});
  add("old.csv");
  const previous=folderSession(dir,config,()=>assert.fail("old file"));
  const state=await previous.poll();
  previous.stop();
  add("new.csv");
  let count=0;
  const next=folderSession(dir,config,async rows=>count+=rows.length,state.files);
  await next.poll();await next.poll();
  assert.equal(count,1);
  assert.equal((await next.poll()).files.length,2);
});
