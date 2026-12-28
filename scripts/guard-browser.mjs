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
  await page.evaluate(()=>{
    const [account]=JSON.parse(localStorage.tj_meta_local).filter(a=>a.id==="guard");
    const other={...account,id:"second",label:"Momentum",nickname:"Momentum",status:"eval",fundedAt:""};
    localStorage.tj_meta_local=JSON.stringify([account,other,
      {kind:"txn",id:"paid",date:"2025-01-05",type:"Payout",amount:1000,accountId:"guard"},
      {kind:"txn",id:"waiting",date:"2025-01-07",type:"Payout",amount:500,accountId:"guard",pending:true}]);
    const trades=JSON.parse(localStorage.tj_trades);
    localStorage.tj_trades=JSON.stringify([...trades,{...trades[0],date:"2025-01-06",netPnl:800,id:"later"},
      {...trades[0],account:other.label,id:"drawdown",netPnl:-1700}]);
  });
  await page.reload();
  async function inspect(selector,name){
    const el=page.locator(selector);
    await el.waitFor();
    await el.evaluate(node=>node.scrollIntoView({block:"start",behavior:"instant"}));
    await page.screenshot({path:"browser-results/"+name+".png"});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    return el.textContent();
  }
  const history=await inspect("[data-cycles]","cycles");
  assert.match(history,/\$1,000 paid/);
  assert.match(history,/\$51,000/);
  assert.match(history,/Pending/);
  await page.click("[data-cycles] [data-txn=waiting]");
  assert.equal(await page.isChecked("#tx-pending"),true);
  await page.click("dialog [data-x=cancel]");
  await page.click("[data-approval=waiting]");
  assert.equal(await page.isChecked("#tx-pending"),false);
  await page.fill("#tx-date","2025-01-08");
  await page.click("dialog [data-x=done]");
  await page.waitForFunction(()=>JSON.parse(localStorage.tj_meta_local).some(t=>t.id==="waiting" && !t.pending && t.requestedAt==="2025-01-07"));
  assert.match(await page.textContent("[data-cycles]"),/Cycle 2/);
  await page.goto(site+"/app#today");
  assert.match(await inspect("[data-brief]","brief"),/Momentum/);
  await page.click("[data-brief] header a");
  await inspect("[data-board]","board");
  await page.click("[data-rank=risk]");
  assert.match(await page.locator("[data-ranked] a").first().textContent(),/Momentum/);
  await page.setViewportSize({width:1300,height:830});
  await page.emulateMedia({colorScheme:"light"});
  await inspect("[data-board]","board-wide");
  await page.goto(site+"/app#settings");
  await page.evaluate(()=>{
    window.deliveries=[];
    window.Notification=class {
      static permission="granted";
      constructor(title,opts){window.deliveries.push(opts.tag)}
    };
  });
  await page.click("[data-alerts]");
  await page.locator("[data-on=briefing]").check();
  assert.equal(await page.inputValue("[data-brief-time]"),"07:00");
  await page.fill("[data-brief-time]","00:00");
  await page.locator("[data-on=quiet]").uncheck();
  await page.click("dialog [data-x=done]");
  await page.waitForFunction(()=>JSON.parse(localStorage.tj_meta_local).some(a=>a.alerts?.briefing?.time==="00:00"));
  await page.waitForFunction(()=>window.deliveries.some(tag=>tag.endsWith("|briefing")));
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  assert.equal(await page.evaluate(()=>window.deliveries.filter(k=>k.endsWith("|briefing")).length),1);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
