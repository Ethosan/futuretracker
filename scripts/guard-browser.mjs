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
  const a=newAccount({id:"guard",label:"Example",firm:"tradeify",firmName:"Tradeify",plan:"tradeify-growth-gauntlet",planName:"Growth Gauntlet",status:"funded",fundedAt:"2025-01-01",purchasedAt:"2025-01-01",rules});
  await page.evaluate(a=>{
    localStorage.tj_meta_local=JSON.stringify([a]);
    localStorage.tj_trades=JSON.stringify([400,-400,2000].map((netPnl,i)=>({
      account:a.label,id:"fixture"+i,instrument:"MNQ",date:"2025-01-0"+(i+2),netPnl,
      entryAt:"2025-01-0"+(i+2)+"T14:20:01Z",exitAt:"2025-01-0"+(i+2)+"T14:22:02Z"
    })));
  },a);
  await page.goto(site+"/app#account/guard");
  await page.reload();
  const panel=page.locator("[data-guard]");
  await panel.waitFor();
  assert.match(await panel.textContent(),/\$3,000 to target/);
  assert.match(await panel.textContent(),/\$55,000/);
  const shot=async name=>{
    await panel.evaluate(el=>el.scrollIntoView({block:"start"}));
    await page.screenshot({path:"browser-results/guard-"+name+".png"});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  assert.match(await panel.textContent(),/Best day · 2025-01-04/);
  await shot("desktop");
  await page.locator("[data-guard] [data-day]").press("Home");
  assert.match(await page.textContent("[data-day-info]"),/2025-01-02/);
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({colorScheme:"dark"});
  await page.locator("html[data-look=midnight]").waitFor();
  await shot("mobile");
  await page.click("[data-sim-toggle]");
  await page.fill("[data-change]","2500");
  await page.fill("[data-withdraw]","1500");
  const text=await page.textContent("[data-projection]");
  assert.match(text,/\$56,250/);
  assert.match(text,/\$1,750/);
  assert.match(text,/\$1,350/);
  await page.locator("[data-sim]").evaluate(el=>el.scrollIntoView());
  await page.screenshot({path:"browser-results/guard-sim.png"});
  await page.click("[data-reset-sim]");
  assert.equal(await page.inputValue("[data-change]"),"");
  await page.click("[data-guard] [data-edit]");
  assert.equal(await page.inputValue("#funded-minBalance"),"53000");
  assert.equal(await page.inputValue("#funded-consistencyWindow"),"cycle");
  await page.locator("[data-allrules] summary").click();
  await page.selectOption("#funded-consistencyWindow","phase");
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(localStorage.tj_meta_local).some(a=>a.rules?.funded?.consistencyWindow==="phase"));
  await page.reload();
  await panel.waitFor();
  assert.match(await panel.textContent(),/carry across payouts/);
  assert.match(await panel.textContent(),/Best day · 2025-01-04/);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
