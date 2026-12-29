import test from "node:test";
import assert from "node:assert/strict";
import { mentor } from "../functions/api/mentor.js";
import { mentorSummary, profile } from "../src/app/mentor.js";

const env = {DEEPSEEK_API_KEY:"server-secret",FLOE_MENTOR_USERS:"g:1,g:2"};
const origin = "https://example.test";
const input = {action:"ask",question:"How is my rhythm?",tone:"warm",focus:"growth",stage:"funded"};
function run(body, send, id="g:1", config=env, source=origin) {
  const text = JSON.stringify(body);
  const request = new Request(origin+"/api/mentor", {method:"POST",body:text,
    headers:{Origin:source,"Content-Length":String(Buffer.byteLength(text)),"Content-Type":"application/json"}});
  return mentor({request,env:config},async()=>id,send);
}

test("mentor disabled without secrets, wrong origin or uninvited user, and status never calls provider",async()=>{
  let calls=0;
  const send=()=>calls++;
  assert.equal((await run(input,send,"g:1",{})).status,404);
  assert.equal((await run(input,send,"g:1",env,"https://other.test")).status,404);
  assert.equal((await run(input,send,"g:11")).status,404);
  assert.equal((await run({...input,question:"x".repeat(251)},send)).status,400);
  assert.deepEqual(await (await run({action:"status"},send)).json(),{available:true});
  assert.equal(calls,0);
});

test("only selected summaries go upstream, only plain answer comes back",async()=>{
  const stats=mentorSummary(profile([{date:"2026-01-02",netPnl:-40,account:"private"}]),{phase:"funded",room:50,missingPnl:true});
  assert.equal(stats.estimatedFloorRoomUSD,undefined);
  assert.equal(stats.meanLossUSD,40);
  const result=await run({...input,stats:{...stats,notes:"private",account:1234},email:"private"},async(url,options)=>{
    assert.equal(url,"https://api.deepseek.com/chat/completions");
    assert.equal(options.headers.Authorization,"Bearer server-secret");
    assert.doesNotMatch(options.body,/private|1234|server-secret/);
    assert.equal(JSON.parse(JSON.parse(options.body).messages[1].content).summary.trades,1);
    return Response.json({choices:[{message:{content:"Good question!",reasoning_content:"private"}}]});
  });
  assert.deepEqual(await result.json(),{answer:"Good question!"});
});

test("provider errors stay private and bursts are throttled",async()=>{
  const send=async()=>new Response("provider details",{status:429});
  for(let i=0;i<5;i++){
    const res=await run(input,send,"g:2");
    assert.equal(res.status,502);
    assert.deepEqual(await res.json(),{});
  }
  assert.equal((await run(input,send,"g:2")).status,429);
});
