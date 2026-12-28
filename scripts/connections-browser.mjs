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
  await page.goto(site+"/app#connections");
  await page.waitForSelector(".cx-drop");
  const shot=async name=>{
    await page.screenshot({path:"browser-results/connections-"+name+".png"});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  };
  await shot("desktop");
  await page.setViewportSize({width:375,height:812});
  await page.emulateMedia({colorScheme:"dark"});
  await page.locator("html[data-look=midnight]").waitFor();
  await shot("mobile");
  await page.click('.cx-grid a[href="#connections/Tradovate"]');
  await page.setInputFiles(".cx-drop input",{name:"example.csv",mimeType:"text/csv",buffer:Buffer.from(
    "account,symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp\nTest,MNQH7,1,2,2,21900,21980,320,12/28/2025 09:31:05,12/28/2025 09:49:07")});
  await page.waitForFunction(()=>document.querySelector("[name=account]")?.value==="Test");
  await page.fill("[name=zone]","America/Chicago");
  await page.click("[data-file] button.primary");
  await page.waitForSelector('[data-do=save]');
  await shot("preview");
  await page.click('[data-do=save]');
  await page.getByText(/1 imported/).waitFor();
  await page.click("[data-file] button.primary");
  await page.getByText(/1 already seen/).waitFor();
  assert.equal(await page.locator("[data-do=save]").count(),0);
  // Fictional candles confined to this isolated local test browser.
  await page.goto(site+"/app#trades");
  await page.click('[data-m="list"]');
  const openTrade=()=>page.locator("#view [data-trade]").first().click();
  await openTrade();
  await page.click("[data-bars] > summary");
  const minutes=["Timestamp,Open,High,Low,Close,Symbol,Contract,Source"];
  for(let i=0;i<33;i++){
    if(i===7)continue;
    const at=new Date(Date.UTC(2025,11,28,15,25+i)).toISOString();
    const o=21900+(i-6)*4+(i%3)*3;
    minutes.push([at,o,o+10,o-8,o+(i%3?5:-6),"MNQ","MNQH7","Test fixture"].join(","));
  }
  await page.setInputFiles("[data-bars] input[type=file]",{name:"fixture.csv",mimeType:"text/csv",buffer:Buffer.from(minutes.join("\n"))});
  await page.click("[data-import-bars]");
  await page.waitForSelector("[data-player]");
  assert.match(await page.textContent("[data-sample]"),/Missing 1 min/);
  await page.click("[data-player] [data-entry]");
  assert.equal(await page.isVisible("[data-moves]"),false);
  await page.click("[data-player] [data-next]");
  assert.match(await page.textContent("[data-player] [data-prices]"),/No candle/);
  await page.click("[data-player] [data-exit]");
  await page.locator("[data-review-chart]").evaluate(el=>el.scrollIntoView({block:"start"}));
  await shot("replay");
  await page.click("[data-player] [data-play]");
  await page.getByText("Pause",{exact:true}).click();
  await page.click('dialog [data-x="cancel"]');
  await openTrade();
  await page.waitForSelector("[data-player]");
  await page.setViewportSize({width:1300,height:830});
  await page.emulateMedia({colorScheme:"light"});
  await page.locator("html[data-look=frost]").waitFor();
  await page.locator("[data-review-chart]").evaluate(el=>el.scrollIntoView({block:"start"}));
  await shot("overview");
  await page.click("[data-player] [data-entry]");
  assert.match(await page.textContent("[data-prices]"),/15:31:05/);
  await page.click('dialog [data-x="cancel"]');
  await page.setViewportSize({width:375,height:812});
  const now=Date.now();
  await page.route("https://api.topstepx.com/api/**",route=>{
    const end=route.request().url().split("/").pop();
    const entry={id:1,accountId:33,contractId:"C",creationTimestamp:new Date(now-40000).toISOString(),size:1,price:22000,side:0,profitAndLoss:null};
    const results={loginKey:{token:"private-test"},searchById:{contract:{id:"C",name:"MNQH7"}},search:{accounts:[{id:33,name:"Demo"}],trades:[entry,{...entry,id:2,creationTimestamp:new Date(now).toISOString(),price:22001,side:1,profitAndLoss:2}]}};
    return route.fulfill({headers:{"access-control-allow-origin":site},json:{success:true,errorCode:0,...results[end]}});
  });
  await page.goto(site+"/app#connections/ProjectX");
  await page.click("[data-do=api]");
  await page.fill("[name=user]","Demo");
  await page.fill("[name=secret]","test-api-key");
  await page.click("[data-broker] button.primary");
  await page.click("[data-do=account0]");
  await page.click("[data-do=auto]");
  await page.click("[data-do=sync0]");
  await page.getByText(/0 new · Checking every minute/).waitFor();
  await page.click("[data-do=pause0]");
  await page.click("[data-do=stop0]");
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes("test-api-key")),false);
  const actions=[];
  await page.route(site+"/api/tradovate",route=>{
    const {action,sessionId}=route.request().postDataJSON();
    actions.push(action);
    if(actions.length===1)return route.fulfill({status:409,json:{renew:true,sessionId:"fixture"}});
    if(action==="renew")assert.equal(sessionId,"fixture");
    if(action!=="status")return route.fulfill({json:{ok:true}});
    return route.fulfill({json:{enabled:true,connected:!actions.includes("stop"),sessionId:"fixture",
      environment:"demo",accounts:[{name:"Test account",id:1}]}});
  });
  await page.goto(site+"/app#connections/Tradovate");
  await page.getByText("Test account",{exact:true}).waitFor();
  await page.click("[data-do=disconnect]");
  await page.waitForSelector("[data-do=live]");
  assert.deepEqual(actions,["status","renew","status","stop","status"]);
  await shot("oauth");
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
