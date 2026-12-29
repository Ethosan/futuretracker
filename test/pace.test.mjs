import test from "node:test";
import assert from "node:assert/strict";
import {accountMetrics, rulesFromPreset, payoutFigures} from "../src/app/model.js";
import {ruleReply} from "../src/app/firm-guide.js";
import {scenario} from "../src/app/guard.js";

const date=n=>"2026-12-"+String(n).padStart(2,"0");
const account=(id,size=50000)=>({id:"a",label:"P",size,firm:"pace",plan:"pace-"+id,status:"funded",fundedAt:date(1),rules:rulesFromPreset("pace","pace-"+id,size)});
const fill=(day,netPnl)=>({account:"P",date:date(day),netPnl});
const pay=(day,amount,pending=false)=>({accountId:"a",date:date(day),type:"Payout",amount,pending});
const metrics=(a,t=[],p=[],day=20)=>accountMetrics(a,t,p,date(day));

test("Pace Standard keeps the minimum funded balance separate from the permanent next-session upgrade",()=>{
  for(const [size,min,threshold,raised] of [[25000,26500,26500,1000],[50000,53000,53000,2000],[100000,104500,106000,3500],[150000,156500,159000,5000]]){
    const a=account("standard",size), t=[fill(1,threshold-size)];
    assert.equal(metrics(a,t,[],1).dll,a.rules.funded.dll);
    assert.equal(metrics(a,t).rules.minBalance,min);
    assert.equal(metrics(a,[...t,fill(2,-200)]).dll,raised);
  }
});

test("Pace gross calculation applies percentage, paid cycle and lifetime cap before split",()=>{
  const a=account("standard");
  assert.deepEqual(payoutFigures(a.rules.funded,1000),{gross:500,net:450,pct:.5});
  assert.equal(metrics(a,[],[pay(1,1000,true)]).rules.payoutCap,1000);
  assert.equal(metrics(a,[],[pay(1,1000)]).rules.payoutCap,1500);
  const r=metrics(a,[],[pay(1,1000),pay(2,1500),pay(3,900)]).rules;
  assert.deepEqual(payoutFigures(r,5000),{gross:600,net:540,pct:.5});
  a.rules.funded.payoutCap=800;
  assert.equal(metrics(a,[],[pay(1,500)]).rules.payoutCap,800);
});

test("FLEX Daily keeps the buffer after payout and counts losses against the cycle",()=>{
  const a=account("flex-daily");
  const m=metrics(a,[fill(1,1000),fill(2,1000),fill(3,700)]);
  assert.equal(m.rules.buffer,52100);
  assert.equal(m.guard.ready,true);
  assert.equal(payoutFigures(m.rules,m.cyclePnl).gross,600);
  assert.equal(scenario(m,200).remaining,0);
  const next=metrics(a,[fill(1,2700),fill(3,200),fill(4,200),fill(5,200),fill(6,-150)],[pay(2,600)]);
  assert.equal(next.guard.remaining,50);
  assert.equal(next.consistencyOk,false);
  assert.equal(next.earnedContracts,"4 minis / 40 micros");
  assert.match(JSON.stringify(ruleReply(a,next,"payout")),/52,100/);
});

test("FLEX C40 earns size on finalized balances and keeps the highest tier",()=>{
  const a=account("flex-c40",100000);
  assert.equal(metrics(a,[fill(1,3000)],[],1).earnedContracts,"3 minis / 30 micros");
  assert.equal(metrics(a,[fill(1,3000),fill(2,-1000)]).earnedContracts,"8 minis / 80 micros");
  assert.equal(metrics(a,[],[pay(1,1000),pay(2,1250)]).rules.payoutCap,1500);
});

test("Instant loss persists after a new session, unlike a Standard lockout",()=>{
  const a=account("instant",25000);
  assert.equal(metrics(a,[fill(1,-600)]).dailyBreach,date(1));
  assert.equal(metrics(account("standard",25000),[fill(1,-600)]).dailyBreach,undefined);
  assert.equal(metrics(account("instant",150000),[fill(1,9000)]).dll,5250);
});

test("Labs size is micros only and payout tier requires confirmation",()=>{
  const a=account("labs-drop-002",25000),m=metrics(a,[fill(1,1250)]);
  assert.equal(m.earnedContracts,"7 micros");
  assert.equal(m.guard.ready,false);
  assert.match(JSON.stringify(ruleReply(a,m,"payout")),/12,500/);
});
