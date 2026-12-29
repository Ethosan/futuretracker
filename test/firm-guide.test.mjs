import test from "node:test";
import assert from "node:assert/strict";
import { FIRM_PRESETS } from "../src/app/presets.js";
import { accountMetrics, rulesFromPreset } from "../src/app/model.js";
import { firmGuide, ruleReply } from "../src/app/firm-guide.js";
import { ruleSources } from "../src/app/ruleSources.js";

function account(firm,plan,size,status) {
  return {id:"example",label:"A",firm,plan,size,status,rules:rulesFromPreset(firm,plan,size)};
}

test("each listed program has scoped answers and official references for each size",()=>{
  for(const f of FIRM_PRESETS) for(const plan of f.plans) for(const row of plan.sizes) {
    for(const stage of plan.type==="instant"?["funded"]:["eval","funded"]) {
      const a=account(f.id,plan.id,row.size,stage);
      const m=accountMetrics(a,[],[],"2026-12-29");
      const g=firmGuide(a,stage);
      assert.equal(g.name,plan.name);
      if(f.id!=="pace") assert.ok(g.note,plan.id);
      assert.ok(ruleSources(f.id,plan.id,row.size).every(([,url])=>url.startsWith("https://")));
      for(const topic of ["account rules","payouts","check my buffer","winning days","contract size"]){
        const answer=ruleReply(a,m,topic);
        assert.ok(answer.detail.length>0);
        assert.doesNotMatch(JSON.stringify(answer),/undefined|NaN/);
        if(stage==="eval" && topic==="payouts") assert.equal(answer.lines.length,0);
      }
    }
  }
});

test("rule answers respect saved limits, separate paths and do not invent live terms",()=>{
  const a=account("topstep","topstep-eval",50000,"funded");
  a.rules.funded.payoutCap=1750;
  const m=accountMetrics(a,[],[],"2026-12-29");
  assert.match(JSON.stringify(ruleReply(a,m,"payout cap")),/1,750/);
  assert.match(ruleReply(a,m,"minimum days").detail,/Express Consistency/);
  assert.doesNotMatch(ruleReply(a,m,"news trading").detail,/Pace/);
  assert.equal(ruleReply(a,m,"how is my rhythm?"),null);
  assert.equal(firmGuide({...a,size:999},"funded"),null);
  assert.match(firmGuide(a,"live").note,/live agreement/);
});
