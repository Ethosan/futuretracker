import {rulesFromPreset,newAccount} from "../src/app/model.js";
import {chromium} from "playwright";
import {existsSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";

const browser=await chromium.launch({headless:true,channel:"chromium"});
try{
  const page=await browser.newPage({viewport:{width:1300,height:830},reducedMotion:"reduce",serviceWorkers:"block"});
  const errors=[];
  page.on("pageerror",e=>{console.error(e);errors.push(e.message)});
  page.setDefaultTimeout(20000);
  const site="https://floejournal.com";
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.pathname==="/api/tradovate")return route.fulfill({status:404,json:{enabled:false}});
    const path="dist"+url.pathname+(url.pathname==="/app"?".html":"");
    if(url.origin!==site || !existsSync(path) || path.endsWith("/"))return route.abort();
    return route.fulfill({path});
  });
  mkdirSync("browser-results",{recursive:true});
  await page.goto(site+"/app");
  await page.click("[data-setup=local]");
  await page.locator("#view").waitFor();
  const rules=rulesFromPreset("tradeify","tradeify-growth-gauntlet",50000);
  const accounts=["North","South"].map(label=>newAccount({id:label,label,status:"funded",fundedAt:"2025-01-01",rules}));
  await page.evaluate(accounts=>{
    localStorage.tj_meta_local=JSON.stringify(accounts);
    localStorage.tj_trades=JSON.stringify(Array.from({length:10},(_,i)=>({id:"t"+i,account:"North",instrument:"MNQ",date:"2025-01-"+String(i+1).padStart(2,"0"),netPnl:-20})));
  },accounts);
  await page.goto(site+"/app#settings");
  await page.reload();
  await page.click(".mentor-prefs summary");
  await page.click('[data-pref][value=direct]');
  await page.waitForSelector('[value=direct][aria-pressed=true]');
  await page.click(".mentor-prefs a");
  await page.waitForSelector(".mentor");
  const log=page.locator(".mentor-log");
  assert.match(await log.innerText(),/1.0 trades/);
  await page.screenshot({path:"browser-results/pip.png"});
  await page.setViewportSize({width:375,height:812});
  await page.click(".mentor-prefs summary");
  await page.click('[data-pref][value=risk]');
  await page.waitForSelector('[value=risk][aria-pressed=true]');
  await page.screenshot({path:"browser-results/pip-mobile.png",fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.reload();
  await page.waitForSelector(".mentor");
  assert.match(await log.innerText(),/10 recorded losing/);
  await page.locator("[aria-label=\"Mentor account\"]").selectOption("South");
  assert.doesNotMatch(await log.innerText(),/10 recorded losing/);
  await page.fill(".mentor form input","How am I doing?");
  await page.press(".mentor form input","Enter");
  assert.match(await log.innerText(),/first logged session/);
  await page.evaluate(() => Object.defineProperty(window, "LanguageModel", {value:{
    availability:async()=>"available", create:async()=>({prompt:async()=>"reward", destroy(){}})
  }}));
  await page.fill(".mentor form input","How much did I earn per unit at stake?");
  await page.press(".mentor form input","Enter");
  await log.getByText(/Leave the stop blank/).waitFor();
  await page.click(".mentor-prefs summary");
  await page.click('[data-pref][value=warm]');
  await page.waitForSelector('[value=warm][aria-pressed=true]');
  assert.match(await log.innerText(),/Leave the stop blank/);
  assert.equal(await page.locator(".pip-privacy").isVisible(),false);
  const pace=newAccount({id:"pace",label:"Pace Test",firm:"pace",plan:"pace-flex-daily",
    size:50000,status:"funded",fundedAt:"2025-01-01",rules:rulesFromPreset("pace","pace-flex-daily",50000)});
  await page.evaluate(a=>{
    const records=JSON.parse(localStorage.tj_meta_local);
    localStorage.tj_meta_local=JSON.stringify([a,...records.filter(r=>r.kind!=="account")]);
  },pace);
  await page.reload();
  await page.click("[data-ask=rules]");
  assert.match(await log.locator("a").last().getAttribute("href"),/pacefutures\.com/);
  assert.match(await log.innerText(),/52,100/);
  await page.locator(".mentor-log").screenshot({path:"browser-results/mentor-rule.png"});
  await page.goto(site+"/app#account/pace");
  await page.waitForSelector("[data-guard]");
  await page.getByText("Payout estimate and limits",{exact:true}).click();
  assert.match(await page.locator("[data-guard]").innerText(),/52,100/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.goto(site+"/app#settings");
  await page.waitForSelector('[value=risk][aria-pressed=true]',{state:"attached"});
  await page.goto(site+"/app#insights/mentor");
  const requests=[];
  await page.route("**/api/sync",route=>route.fulfill({json:{now:1000,items:[]}}));
  await page.route("**/api/mentor",route=>{
    const body=route.request().postDataJSON();
    if(body.action==="status") return route.fulfill({json:{available:true}});
    requests.push(body);
    return requests.length===1 ? route.fulfill({json:{insight:"Reflect",practice:"Take notes.",summary:{}}}) : route.fulfill({status:503,json:{}});
  });
  await page.evaluate(()=>{
    localStorage.tj_config=JSON.stringify({mode:"cloud"});
    localStorage.tj_gtoken=JSON.stringify({value:"example",expires:Date.now()+3600000});
  });
  await page.reload();
  await page.click(".pip-privacy summary");
  const optIn=page.locator("[data-consent]");
  await optIn.waitFor();
  await page.click("[data-ask=growth]");
  assert.equal(requests.length,0);
  await page.check("[data-history]");
  await optIn.check();
  await page.click("[data-ask=growth]");
  await log.getByText("What I used").waitFor();
  assert.equal(requests[0].scope,"question");
  assert.equal(requests[0].consent,"pip-v2");
  assert.ok(!("stats" in requests[0]));
  await page.click("[data-ask=risk]");
  await log.getByText(/DeepSeek is unavailable/).waitFor();
  assert.equal(requests[1].previousQuestion,"How am I changing?");
  await page.selectOption(".pip-privacy select","journal");
  assert.equal(await optIn.isChecked(),false);
  await page.click("[data-clear-chat]");
  assert.equal(await log.innerText(),"");
  await page.click("[data-ask=days]");
  assert.equal(requests.length,2);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
