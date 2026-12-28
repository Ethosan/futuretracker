import test from "node:test";
import assert from "node:assert/strict";
import {accountMetrics,newAccount,rulesFromPreset} from "../src/app/model.js";
import {allPayoutCycles,rankedAccounts,consistencyRoom,payoutHistory,missingData} from "../src/app/briefing.js";
import {captureNotice,updateCapture,onCaptureChange} from "../src/app/capture-health.js";
import {alertsFor,ALERT_DEFAULTS} from "../src/app/alert-rules.js";

const date=n=>"2026-12-0"+n;
const account=()=>newAccount({id:"a",label:"Alpha",status:"funded",firm:"tradeify",plan:"tradeify-growth-gauntlet",
  rules:rulesFromPreset("tradeify","tradeify-growth-gauntlet",50000)});
const trade=(n,netPnl)=>({date:date(n),account:"Alpha",netPnl,entryAt:date(n)+"T14:00:00Z",exitAt:date(n)+"T14:01:00Z"});
const payout=(n,amount,pending=false)=>({date:date(n),type:"Payout",accountId:"a",amount,pending});

test("briefing follows the true target and alerts at 90% and after an increase",()=>{
  const a=account();
  function read(net){return accountMetrics(a,[trade(1,2000),trade(2,net)],[],date(2))}
  const first=read(0);
  assert.equal(consistencyRoom(first,date(2)).ceiling,2000);
  assert.equal(consistencyRoom(read(-200),date(2)).left,2200);
  const kinds=n=>alertsFor(a,read(n),ALERT_DEFAULTS,date(2)).map(x=>x.kind);
  assert.ok(!kinds(1799).includes("target-near"));
  assert.deepEqual(kinds(1800),["target-near"]);
  assert.deepEqual(kinds(2000.01),["target-raised"]);
  const low=accountMetrics(a,[trade(1,500)],[],date(2));
  assert.equal(consistencyRoom(low,date(2)).ceiling,1200);
  a.rules.funded.strictConsistency=true;
  assert.equal(consistencyRoom(accountMetrics(a,[trade(1,500)],[],date(2)),date(2)).ceiling,1199.99);
});
test("history reconstructs approved cycles once, with phase dates, corrections and same-day warnings",()=>{
  const a=account(),payments=[payout(2,1000),payout(4,800),payout(5,300,true)];
  const fills=[trade(1,2000),trade(3,900),trade(4,300),trade(6,-500)];
  const history=()=>payoutHistory(accountMetrics(a,fills,payments,date(6)),payments);
  const [recent,first]=history();
  assert.deepEqual([recent.number,recent.profit,recent.best,recent.balance,recent.consistency,recent.ambiguous],[2,1200,900,51400,75,true]);
  assert.equal(first.balance,51000);
  assert.equal(first.ambiguous,false);
  a.rules.funded.consistencyWindow="phase";
  assert.equal(history()[0].consistency,62.5);
  fills.push(trade(1,-500));
  assert.equal(history()[1].profit,1500);
  a.resets=[date(3)];
  assert.equal(history().length,1);
  assert.equal(history()[0].balance,50400);
});
test("rank by risk or payout gap and exclude inactive and paper accounts",()=>{
  const a=account(), b={...a,id:"b",label:"Beta"};
  const m=accountMetrics(a,[trade(1,2000),trade(2,1500)],[],date(3));
  const n=accountMetrics(b,[{...trade(1,-1700),account:"Beta"}],[],date(3));
  const metrics=[{a,m},{a:b,m:n},{a:{...a,status:"closed"},m},{a:{...a,firm:"paper"},m}];
  assert.deepEqual(rankedAccounts(metrics,date(3)).map(x=>x.a.id),["b","a"]);
  assert.equal(rankedAccounts(metrics,date(3),"payout")[0].a.id,"a");
  assert.equal(rankedAccounts(metrics,date(3),"risk")[0].a.id,"b");
});
test("flag missing data without certifying, and only surface changes in feed health",()=>{
  const a=account(),m=accountMetrics(a,[trade(1,null)],[],date(2));
  assert.equal(missingData(m),"Missing net P&L");
  assert.equal(m.guard.ready,false);
  assert.ok(alertsFor(a,m,{...ALERT_DEFAULTS,quality:{on:true}},date(2)).some(x=>x.kind==="quality"));
  let changes=0;
  onCaptureChange(()=>changes++);
  updateCapture({waiting:2}); updateCapture({waiting:2});
  assert.equal(changes,1);
  updateCapture({paused:true});
  assert.match(captureNotice(),/paused/);
  updateCapture({});
  assert.equal(captureNotice(),"");
});

test("a recorded approval keeps the request lock and earlier cycles after a reset",()=>{
  const a=account(),p=[{...payout(4,500),requestedAt:date(2)},payout(7,600)];
  const trades=[trade(1,1500),trade(3,-100),trade(6,1000)];
  const m=accountMetrics(a,trades,p,date(8));
  assert.equal(m.history.find(x=>x.date===date(2)).floor,50100);
  assert.equal(m.history.find(x=>x.date===date(2)).debit,0);
  assert.equal(m.history.find(x=>x.date===date(4)).debit,500);
  a.resets=[date(5)];
  const reset=accountMetrics(a,trades,p,date(8));
  const rows=allPayoutCycles(a,reset,p,trades,reset.rules);
  assert.deepEqual(rows.map(r=>r.balance),[50400,50900]);
  assert.equal(rows[1].archived,true);
  assert.equal(reset.payouts,1);
});

test("a recovered drawdown touch raises a warning only on the affected session",()=>{
  const a=account(),m=accountMetrics(a,[trade(1,-2000),trade(1,2300)],[],date(1));
  assert.ok(alertsFor(a,m,ALERT_DEFAULTS,date(1)).some(al=>al.kind==="room" && al.breach));
  assert.ok(!alertsFor(a,m,ALERT_DEFAULTS,date(2)).some(al=>al.kind==="room"));
});
