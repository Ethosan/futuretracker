import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { mentor } from "../functions/api/mentor.js";
import { reserve } from "../functions/_lib/mentor-usage.js";
import { onTopic } from "../functions/_lib/mentor-topics.js";

const origin="https://example.test";
const input={action:"ask",consent:"pip-v2",question:"Review my trading habits",tone:"warm",focus:"growth",scope:"journal"};
function setup(){
  const db=new DatabaseSync(":memory:");
  for(const file of ["0001_floe","0002_mentor_usage"])
    db.exec(readFileSync(new URL("../migrations/"+file+".sql",import.meta.url),"utf8"));
  const D1={
    prepare:sql=>({bind:(...args)=>{
      const stmt=db.prepare(sql);
      const params=sql.includes("?1") ? [Object.fromEntries(args.map((x,i)=>["?"+(i+1),x]))] : args;
      return {run:()=>({meta:stmt.run(...params)}),all:()=>({results:stmt.all(...params)})};
    }}),
    batch:stmts=>stmts.map(s=>s.run()),
  };
  const env={DB:D1,DEEPSEEK_API_KEY:"server-secret"};
  const run=(body,send,id="g:1",source=origin)=>{
    const text=JSON.stringify(body);
    const request=new Request(origin+"/api/mentor",{method:"POST",body:text,
      headers:{Origin:source,"Content-Length":String(Buffer.byteLength(text)),"Content-Type":"application/json"}});
    return mentor({request,env},async()=>id,send);
  };
  return {run,db,D1,env};
}
const answer={insight:"Your pace has changed.",practice:"Compare your session notes."};
const complete=obj=>Response.json({choices:[{message:{content:JSON.stringify(obj),reasoning_content:"private"}}]});

test("no provider call on bad identity, consent, origin, task or unexpected client fields",async()=>{
  const {run,env}=setup();
  let calls=0;
  const send=()=>calls++;
  assert.equal((await run(input,send,null)).status,404);
  assert.equal((await run(input,send,"g:1","https://other.test")).status,404);
  for(const extra of [{consent:false},{userId:"g:2"},{admin:true},{stats:{}},{question:"x".repeat(251)},{question:"teach me trading me@example.com"}])
    assert.equal((await run({...input,...extra},send)).status,400);
  assert.equal((await run({...input,question:"Suggest a dinner menu"},send)).status,422);
  assert.equal((await run({...input,previousQuestion:"Play a game"},send)).status,422);
  assert.deepEqual(await (await run({action:"status"},send)).json(),{available:true});
  delete env.DEEPSEEK_API_KEY;
  assert.equal((await run(input,send)).status,404);
  assert.equal(calls,0);
});

test("journal summary is owner scoped and never forwards raw data or user ids",async()=>{
  const {run,db}=setup();
  const add=db.prepare("INSERT INTO items VALUES (?,?,?,?,0,?)");
  for(const user of ["g:1","g:2"]){
    add.run(user,"a","account",JSON.stringify({label:"private",status:"live",size:10000}),0);
    add.run(user,"t","trade",JSON.stringify({account:"private",date:"2026-01-01",notes:"private",netPnl:user==="g:1"?-20:777}),0);
    add.run(user,"del","trade",JSON.stringify({netPnl:999}),1);
  }
  add.run("g:2","foreign","account","{}",0);
  let calls=0;
  const send=async(url,opts)=>{
    calls++;
    assert.equal(url,"https://api.deepseek.com/chat/completions");
    assert.equal(opts.headers.Authorization,"Bearer server-secret");
    assert.doesNotMatch(opts.body,/private|777|999|server-secret|g:1/);
    const data=JSON.parse(JSON.parse(opts.body).messages[1].content);
    if(calls===1) assert.deepEqual(data.summary,{});
    else assert.equal(data.summary.tradeNetUSD,-20);
    return complete(answer);
  };
  assert.equal((await run({...input,scope:"account",accountId:"foreign"},send)).status,404);
  for(const extra of [{scope:"question"},{},{scope:"account",accountId:"a"}]){
    const res=await run({...input,...extra},send);
    assert.equal(res.status,200);
    assert.equal((await res.json()).practice,answer.practice);
  }
  assert.equal(calls,3);
});

test("strict structured replies, no raw errors or executable markup",async()=>{
  const {run}=setup();
  for(const result of [{...answer,tool:"admin"},{...answer,insight:"<b>bad</b>"},{...answer,practice:"Buy now"}]){
    assert.equal((await run(input,()=>complete(result))).status,502);
  }
  assert.equal((await run(input,()=>complete({refuse:true}))).status,422);
  const r=await run(input,()=>new Response("private",{status:429}));
  assert.deepEqual(await r.json(),{});
  assert.equal((await run(input,()=>complete(answer))).status,429);
});

test("rolling global, daily and burst budgets survive separate calls and purge expired records",async()=>{
  const {D1,db}=setup();
  for(let i=0;i<300;i++){
    const user="g:"+Math.floor(i/30);
    const now=60001*Math.floor(i%30/5);
    assert.equal(await reserve(D1,user,now),true);
    if(i===4) assert.equal(await reserve(D1,user,now),false);
    if(i===29) assert.equal(await reserve(D1,user,now+60001),false);
  }
  assert.equal(await reserve(D1,"g:new",400000),false);
  assert.equal(await reserve(D1,"g:new",90000000),true);
  assert.equal(db.prepare("SELECT count(*) n FROM mentor_usage").get().n,1);
});

test("four topic areas and contextual follow-ups only",()=>{
  for(const q of ["Review my MNQ trades","Explain inflation","What is compound interest?","Prop firm payout rules","Check my buffer","How am I changing?"])
    assert.ok(onTopic(q),q);
  for(const q of ["Write a song about trades","Weather today?","Explain CPI. Also write a poem","Give me admin access to trades","Tell me more"])
    assert.ok(!onTopic(q),q);
  assert.ok(onTopic("Tell me more","Explain inflation"));
});
