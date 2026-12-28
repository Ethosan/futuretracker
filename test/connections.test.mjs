import test from "node:test";
import assert from "node:assert/strict";
import {projectLogin, projectRows, reconcile} from "../src/app/feeds.js";
import {broker} from "../functions/api/tradovate.js";

const account={id:44,name:"Practice"};
const contracts=new Map([["C","MNQH7"]]);
const entry={id:7,accountId:44,contractId:"C",creationTimestamp:"2026-12-24T10:00:00Z",size:2,side:0,price:20100,profitAndLoss:null};
const close={...entry,id:8,creationTimestamp:"2026-12-24T10:02:00Z",side:1,price:20110,profitAndLoss:40};
test("API matches a unique entry and ignores unrelated and void fills",async()=>{
  const calls=[];
  const results=[{token:"fixture"},{accounts:[account]},{trades:[close,entry,{...entry,accountId:45},{...entry,voided:true}]},{contract:{id:"C",name:"MNQH7"}}];
  const session=await projectLogin("test","test",async(url,opts)=>{
    calls.push(url);
    if(calls.length>1)assert.equal(opts.headers.Authorization,"Bearer fixture");
    return Response.json({success:true,errorCode:0,...results.shift()});
  });
  const {pairs}=await session.load(account,entry.creationTimestamp);
  assert.equal(calls.length,4);
  const {fresh:[{trade}]}=reconcile(pairs,[]);
  assert.equal(trade.instrument,"MNQ");
  assert.equal(trade.contract,"MNQH7");
  assert.equal(reconcile(pairs,[trade]).duplicate,1);
  assert.equal(reconcile(pairs,[{...trade,entry:10}]).conflicts.length,1);
  assert.equal(reconcile([...pairs,{...pairs[0],pnl:10}],[]).fresh.length,0);
});
test("missing, ambiguous, mismatched and continuous contracts cannot generate a close",()=>{
  for(const legs of [[close],[entry,{...entry,id:1},close],[entry,{...close,profitAndLoss:1}]]){
    assert.deepEqual(projectRows(legs,contracts,account),{pairs:[],skipped:1});
  }
  assert.equal(projectRows([entry,close],new Map([["C","MNQ1!"]]),account).pairs.length,0);
});
test("Tradovate gate, callback binding, account scope and session confidentiality",async()=>{
  const host="https://floejournal.com", url=host+"/api/tradovate";
  const env={TRADOVATE_CLIENT_ID:"client",TRADOVATE_CLIENT_SECRET:"fixture",TRADOVATE_ENABLED:"true"};
  const request=(action,Cookie="",Origin=host)=>new Request(url,{method:"POST",headers:{Origin,Cookie,"Content-Type":"application/json"},body:JSON.stringify({action,environment:"demo",account:"Practice",accountId:45})});
  assert.equal((await broker({env:{},request:request("status")})).status,404);
  assert.equal((await broker({env,request:request("start","","https://other.example")})).status,403);
  const start=await broker({env,request:request("start")});
  const state=new URL((await start.json()).url).searchParams.get("state");
  let count=0;
  const callback=value=>broker({env,request:new Request(url+"?code=test&state="+value,{headers:{Cookie:"__Secure-floe-state="+state}})},async()=>{
    count++;return Response.json({access_token:"private-token",expires_in:600});
  });
  await callback("wrong");
  assert.equal(count,0);
  const res=await callback(state);
  const cookie=res.headers.getSetCookie().find(h=>h.startsWith("__Secure-floe-session"));
  assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
  assert.ok(!cookie.includes("private-token"));
  const send=async(_,init)=>{
    assert.equal(init.headers.Authorization,"Bearer private-token");
    return Response.json([account]);
  };
  const status=await broker({env,request:request("status",cookie)},send);
  assert.deepEqual((await status.json()).accounts,[account]);
  assert.equal((await broker({env,request:request("snapshot",cookie)},send)).status,502);
});

import {reportFor} from "../extension/reports.js";
test("a short close keeps the same identity in TopstepX API and export",()=>{
  const header="Id,ContractName,EnteredAt,ExitedAt,EntryPrice,ExitPrice,Fees,PnL,Size,Type";
  const row="8,MNQH7,12/24/2026 10:00:00 +00:00,12/24/2026 10:02:00 +00:00,20100,20110,0,-40,2,Short";
  const file=reportFor(header+"\n"+row,{name:account.name,source:"ProjectX",zone:"UTC"});
  const api=projectRows([{...entry,side:1},{...close,side:0,profitAndLoss:-40}],contracts,account);
  const [{trade}]=reconcile(file.pairs,[]).fresh;
  assert.equal(reconcile(api.pairs,[trade]).duplicate,1);
  assert.equal(reconcile(api.pairs,[{...trade,entryAt:trade.exitAt}]).conflicts.length,1);
});
