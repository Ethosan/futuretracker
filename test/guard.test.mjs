import test from "node:test";
import assert from "node:assert/strict";
import {accountMetrics, rulesFromPreset, newAccount, payoutProgress} from "../src/app/model.js";
import {durationCheck,scenario} from "../src/app/guard.js";
import {alertsFor} from "../src/app/alert-rules.js";
import {payoutPlan} from "../src/app/status.js";

const account=(firm="tradeify",plan="tradeify-growth-gauntlet",size=50000)=>newAccount({
  id:"a",label:"A",firm,plan,size,status:"funded",rules:rulesFromPreset(firm,plan,size)
});
const date=n=>"2026-12-"+String(n).padStart(2,"0");
const fill=(day,netPnl,seconds=11)=>({account:"A",date:date(day),netPnl,
  entryAt:date(day)+"T13:05:00Z",exitAt:date(day)+"T13:05:"+seconds+"Z"});
const pay=(day,pending=false)=>({type:"Payout",accountId:"a",date:date(day),amount:1500,pending});

test("Gauntlet 50K first $2,000 day raises payout target, not today's EOD floor",()=>{
  const a=account(),m=accountMetrics(a,[fill(1,2000)],[],date(1));
  assert.deepEqual([m.floor,m.room,m.projected,m.balance],[48000,4000,50000,52000]);
  assert.deepEqual([m.guard.target,m.guard.requiredBalance,m.guard.remaining],[5000,55000,3000]);
  assert.equal(m.guard.state,"Payout restricted");
  assert.equal(payoutProgress(m),0.4);
  assert.equal(payoutPlan(a,m).ready,false);
  assert.equal(m.floorHit,"");
  assert.equal(m.guard.capHit,null);
  const next=scenario(m,2500,1500);
  assert.deepEqual([next.requiredBalance,next.remaining,next.afterRoom],[56250,1750,2900]);
  assert.equal(m.balance,52000);
});
test("the funded floor locks and the increased daily loss applies next session",()=>{
  const a=account(),trades=[fill(1,2000),fill(2,1000)];
  const m=accountMetrics(a,trades,[],date(2));
  assert.deepEqual([m.floor,m.projected,m.dll],[50000,50100,1250]);
  const n=accountMetrics(a,[...trades,fill(3,2000)],[],date(3));
  assert.deepEqual([n.floor,n.dll,n.consistency,n.consistencyOk],[50100,2000,40,true]);
  assert.equal(n.guard.remaining,0);
});
test("pending requests lock immediately, posted payouts debit once and restart consistency",()=>{
  const a=account(),trades=[fill(1,2000),fill(2,1200),fill(3,1800)];
  const p=accountMetrics(a,[fill(1,2000)],[pay(2,true)],date(2));
  assert.deepEqual([p.balance,p.floor,p.payouts,p.cyclePnl],[52000,50100,0,2000]);
  assert.equal(p.guard.state,"Payout pending");
  const m=accountMetrics(a,[...trades,fill(5,500),fill(6,500),fill(7,500)],[pay(4)],date(7));
  assert.deepEqual([m.balance,m.paidOut,m.cyclePnl,m.bestDay,m.guard.remaining],[55000,1500,1500,500,0]);
  assert.equal(m.guard.ready,true);
  assert.equal(m.guard.nextDate,date(7));
  assert.equal(m.history[3].debit,1500);
  const same=accountMetrics(a,trades,[pay(3)],date(6));
  assert.equal(same.guard.ambiguous,true);
});
test("ten seconds and exactly half are insufficient, missing precision stays unknown",()=>{
  const r=account().rules.funded;
  const half=durationCheck([fill(1,100,10),fill(2,100,11)],r);
  assert.equal(half.tradesOk,false);
  assert.equal(half.profitOk,false);
  const mixed=durationCheck([fill(1,500,10),fill(2,100,11),fill(3,100,12)],r);
  assert.equal(mixed.tradesOk,true);
  assert.equal(mixed.profitOk,false);
  assert.equal(durationCheck([{...fill(1,100),entryAt:""}],r).tradesOk,null);
});
test("a daily stop and historical floor touch survive a later recovery",()=>{
  const a=account();
  const m=accountMetrics(a,[fill(1,-1250),fill(1,1500)],[],date(1));
  assert.equal(m.guard.state,"Soft limit hit");
  assert.equal(m.dllRoom,0);
  assert.equal(alertsFor(a,m).find(x=>x.kind==="dll").breach,false);
  const n=accountMetrics(a,[fill(1,-2000),fill(1,2500)],[],date(2));
  assert.equal(n.floorHit,date(1));
  assert.equal(n.guard.ready,false);
});
test("custom caps and lifetime payouts are separate from consistency restrictions",()=>{
  const a=account();a.rules.funded.dailyProfitCap=900;
  const m=accountMetrics(a,[fill(1,1000),fill(2,800)],[],date(3));
  assert.equal(m.guard.capHit,true);
  assert.equal(scenario(m,901).overCap,true);
  assert.equal(alertsFor(a,m).find(x=>x.kind==="consistency").breach,false);
  const closed=accountMetrics(a,[fill(1,15000)],[2,3,4,5,6].map(d=>pay(d)),date(7));
  assert.ok(closed.guard.exhausted);
  assert.equal(closed.guard.ready,false);
});
test("Apex uses a strict threshold while Rapid Pro changes its cap for payout four",()=>{
  const apex=accountMetrics(account("apex","apex-eval"),[fill(1,2000),fill(2,2000)],[],date(3));
  assert.equal(apex.consistencyOk,false);
  assert.equal(apex.guard.remaining,0.01);
  const rapid=account("fundednext-futures","fundednext-futures-rapid-pro");
  const m=accountMetrics(rapid,[fill(1,10000)],[2,3,4].map(d=>pay(d)),date(5));
  assert.equal(m.rules.payoutCap,1250);
  assert.equal(rapid.rules.funded.payoutCap,1000);
  assert.equal(m.guard.target,500);
});

test("P&L-only entries affect risk but cannot certify holding duration",()=>{
  const m=accountMetrics(account(),[{...fill(1,-1500),excludeFromStats:true}],[],date(1));
  assert.equal(m.trades,0);
  assert.equal(m.room,500);
  assert.equal(m.guard.duration.tradesOk,null);
  assert.equal(m.guard.duration.unknown,1);
});

test("Apex tiers advance on approval and keep a safety reserve",()=>{
  const a=account("apex","apex-eval");
  const m=accountMetrics(a,[],[pay(1),pay(2),pay(3,true)],date(4));
  assert.equal(m.rules.payoutCap,2000);
  assert.equal(m.rules.reserve,52100);
  assert.equal(m.guard.ready,false);
});

test("highest net session survives reloads, smaller days, losses and a pending request",()=>{
  const a=account();
  const journal=JSON.parse(JSON.stringify([a,[fill(3,-300),fill(2,800),fill(1,2300),fill(1,-300)],[pay(4,true)]]));
  const m=accountMetrics(...journal,date(5));
  assert.deepEqual([m.bestDay,m.guard.bestDate,m.guard.consistencyTarget,m.guard.remaining],[2000,date(1),5000,2500]);
  const next=accountMetrics(a,[...journal[1],fill(5,2100)],journal[2],date(5));
  assert.deepEqual([next.bestDay,next.guard.bestDate,next.guard.consistencyTarget],[2100,date(5),5250]);
  const corrected=accountMetrics(a,[...journal[1],fill(5,2100),fill(5,-500)],journal[2],date(6));
  assert.equal(corrected.guard.bestDate,date(1));
});
test("phase-wide consistency keeps both numerator and denominator across payouts",()=>{
  const a=account();
  a.rules.funded.consistencyWindow="phase";
  const m=accountMetrics(a,[fill(1,2000),fill(2,1000),fill(4,500)],[pay(3)],date(5));
  assert.equal(m.bestDay,2000);
  assert.equal(m.guard.bestDate,date(1));
  assert.equal(m.cyclePnl,500);
  assert.equal(m.consistency,2000/3500*100);
  assert.equal(m.guard.remaining,1500);
  assert.equal(scenario(m,1500).share,40);
  a.resets=[date(4)];
  assert.equal(accountMetrics(a,[fill(1,2000),fill(4,500)],[pay(3)],date(6)).bestDay,500);
});
test("progressive plans use approved count, preserve legacy and fixed rates",()=>{
  for(const firm of ["tradeify","pace"]){
    const a=account(firm,firm==="pace"?"pace-instant":"tradeify-lightning");
    a.purchasedAt="2026-01-01";
    const read=payments=>accountMetrics(a,[fill(5,500)],payments,date(6));
    assert.equal(read([pay(1,true)]).consistencyLimit,20);
    assert.equal(read([pay(1)]).consistencyLimit,25);
    assert.equal(read([pay(1),pay(2)]).consistencyLimit,30);
    assert.equal(a.rules.funded.consistency,20);
    if(firm==="tradeify"){
      a.purchasedAt="2025-09-12";
      assert.equal(read([pay(1)]).rules.verifySchedule,true);
      a.purchasedAt="2025-09-11";
      assert.equal(read([pay(1)]).consistencyLimit,20);
    }
    a.rules.funded.consistencySchedule="fixed";
    assert.equal(read([pay(1),pay(2)]).consistencyLimit,20);
  }
});
