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
  await page.locator(".mentor select").selectOption("South");
  assert.doesNotMatch(await log.innerText(),/10 recorded losing/);
  await page.fill(".mentor input","How am I doing?");
  await page.press(".mentor input","Enter");
  assert.match(await log.innerText(),/first logged session/);
  await page.evaluate(() => Object.defineProperty(window, "LanguageModel", {value:{
    availability:async()=>"available", create:async()=>({prompt:async()=>"reward", destroy(){}})
  }}));
  await page.fill(".mentor input","How much did I earn per unit at stake?");
  await page.press(".mentor input","Enter");
  await log.getByText(/Leave the stop blank/).waitFor();
  await page.click(".mentor-prefs summary");
  await page.click('[data-pref][value=warm]');
  await page.waitForSelector('[value=warm][aria-pressed=true]');
  assert.match(await log.innerText(),/Leave the stop blank/);
  await page.goto(site+"/app#settings");
  await page.waitForSelector('[value=risk][aria-pressed=true]',{state:"attached"});
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
