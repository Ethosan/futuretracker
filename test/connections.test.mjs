import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
function database(){
  const db=new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../scripts/broker-sessions.sql",import.meta.url),"utf8"));
  return {db,prepare(sql){
    const query=db.prepare(sql);
    return {bind(...args){
      return {first:()=>query.get(...args),run:()=>({meta:query.run(...args)})};
    }};
  }};
}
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
  const env={BROKER_SESSIONS:database(),TRADOVATE_CLIENT_ID:"client",TRADOVATE_CLIENT_SECRET:"fixture",TRADOVATE_ENABLED:"true"};
  let sessionId;
  const request=(action,Cookie="",Origin=host)=>new Request(url,{method:"POST",headers:{Origin,Cookie,"Content-Type":"application/json"},body:JSON.stringify({action,sessionId,environment:"demo",account:"Practice",accountId:45})});
  assert.equal((await broker({env:{...env,BROKER_SESSIONS:undefined},request:request("status")})).status,404);
  assert.equal((await broker({env:{...env,TRADOVATE_ENABLED:"false"},request:request("status")})).status,404);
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
  assert.match(cookie,/^__Secure-floe-session=[a-f0-9-]{36};/);
  const row=env.BROKER_SESSIONS.db.prepare("SELECT * FROM broker_sessions").get();
  assert.ok(!row.ciphertext.includes("private-token"));
  assert.ok(!cookie.includes(row.handle_hash));
  const send=async(_,init)=>{
    assert.equal(init.headers.Authorization,"Bearer private-token");
    return Response.json([account]);
  };
  const status=await broker({env,request:request("status",cookie)},send);
  const info=await status.json();
  sessionId=info.sessionId;
  assert.deepEqual(info.accounts,[account]);
  assert.equal((await broker({env,request:request("snapshot",cookie)},send)).status,502);
  assert.equal((await broker({env,request:request("stop",cookie)},send)).status,200);
  const stale=await broker({env,request:request("status",cookie)},send);
  assert.equal((await stale.json()).connected,false);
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

test("Tradovate renews once per rotation, separates demo reads and bounds session duration",async t=>{
  const start=Date.now();
  t.mock.method(Date,"now",()=>start);
  const origin="https://floejournal.com",url=origin+"/api/tradovate";
  const env={BROKER_SESSIONS:database(),TRADOVATE_ENABLED:"true",TRADOVATE_CLIENT_ID:"fixture",TRADOVATE_CLIENT_SECRET:"fixture"};
  let cookie="",sessionId,rotations=0;
  const send=async(path,options)=>{
    if(path.endsWith("/account/list")){
      assert.equal(path,"https://demo.tradovateapi.com/v1/account/list");
      assert.equal(options.headers.Authorization,"Bearer access"+rotations);
      return Response.json([account]);
    }
    assert.equal(path,"https://live.tradovateapi.com/v1/auth/oauthtoken");
    const body=JSON.parse(options.body);
    if(body.grant_type==="refresh_token"){
      assert.equal(body.refresh_token,"renew"+rotations);
      rotations++;
    }else assert.equal(body.grant_type,"authorization_code");
    return Response.json({access_token:"access"+rotations,expires_in:4800,
      refresh_token:"renew"+rotations,refresh_token_expires_in:93600});
  };
  const post=action=>broker({env,request:new Request(url,{method:"POST",headers:{
    Origin:origin,Cookie:cookie,"Content-Type":"application/json"
  },body:JSON.stringify({action,sessionId,environment:"demo"})})},send);
  const state=new URL((await (await post("start")).json()).url).searchParams.get("state");
  const response=await broker({env,request:new Request(url+"?code=fixture&state="+state,
    {headers:{Cookie:"__Secure-floe-state="+state}})},send);
  const update=res=>{
    const value=res.headers.getSetCookie().find(h=>h.startsWith("__Secure-floe-session"));
    assert.doesNotMatch(value,/access\d|renew\d/);
    cookie=value.split(";")[0];
  };
  update(response);
  sessionId=(await (await post("status")).json()).sessionId;
  assert.ok(sessionId);
  for(const minutes of [79,170]){
    t.mock.method(Date,"now",()=>start+minutes*60000);
    assert.equal((await post("status")).status,409);
    const rotated=await post("renew");
    assert.equal(rotated.status,200);
    assert.equal(rotated.headers.has("Set-Cookie"),false);
    assert.equal((await post("renew")).headers.has("Set-Cookie"),false);
    assert.equal((await (await post("status")).json()).sessionId,sessionId);
  }
  assert.equal(rotations,2);
  sessionId="another-session";
  assert.equal((await post("renew")).status,401);

  t.mock.method(Date,"now",()=>start+12*3600000);
  assert.equal((await (await post("status")).json()).connected,false);
  assert.match((await post("stop")).headers.get("Set-Cookie"),/Max-Age=0/);
  assert.equal(env.BROKER_SESSIONS.db.prepare("SELECT count(*) AS n FROM broker_sessions").get().n,0);
});
