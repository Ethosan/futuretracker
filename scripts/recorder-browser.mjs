// Exercise the built ZIP and site together. All web traffic, including feedback, stays in fixtures.
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const output = "browser-results";
const dir = resolve(output, "unpacked");
mkdirSync(dir, { recursive: true });
for (const [name, bytes] of Object.entries(unzipSync(readFileSync("dist/floe-extension.zip")))) {
  assert.match(name, /^[\w.-]+$/);
  writeFileSync(resolve(dir, name), bytes);
}
const site = "https://fixture.tradesystem.io";
const manifest = JSON.parse(readFileSync(resolve(dir, "manifest.json")));
// Pre-grant the simulated account's host only in this disposable test copy.
manifest.host_permissions = [site + "/*"];
writeFileSync(resolve(dir, "manifest.json"), JSON.stringify(manifest));
const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium", headless: true, reducedMotion: "reduce", colorScheme: "light",
  viewport: { width: 1120, height: 850 },
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
ctx.setDefaultTimeout(40000);
const errors = [];
ctx.on("page", p => p.on("pageerror", e => errors.push(e.message)));
const journal = "https://floejournal.com";
const reports = [];
await ctx.route("**/*", route => {
  const url = new URL(route.request().url());
  if (url.protocol === "chrome-extension:") return route.continue();
  if (url.origin === site) return route.fulfill({ contentType:"text/html", body:
    '<div data-active-account="demo123">demo123</div><button data-account-id="demo123">MES SHORT &middot; 2026-07-14 09:00:05 Exit 09:04:03 1 contract 3m 58s 5,000 &rarr; 5,001 -$6.25</button>' });
  if (url.pathname === "/rest/v1/feedback") {
    const headers = { "access-control-allow-origin":journal, "access-control-allow-headers":"*", "access-control-allow-methods":"POST" };
    if (route.request().method() === "OPTIONS") return route.fulfill({status:204, headers});
    reports.push(route.request().postDataJSON());
    return route.fulfill({ status:reports.length === 1 ? 503 : 201, headers });
  }
  if (url.origin !== journal || url.pathname === "/sw.js") return route.abort();
  const name = "dist" + url.pathname + (["/app","/extension","/support"].includes(url.pathname) ? ".html" : "");
  return existsSync(name) && !name.endsWith("/") ? route.fulfill({path:name}) : route.abort();
});

// Compare rendered palette and geometry against fixed tolerances. Keep full images for review.
async function snapshot(page, name, selector, dark) {
  await page.bringToFront();
  const element = page.locator(selector);
  const bytes = await element.screenshot({path:output + "/" + name + ".png",animations:"disabled"});
  const { data, width, height } = PNG.sync.read(bytes);
  let surface = 0, blue = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (dark ? data[i] < 65 && data[i+2] < 110 : data[i] > 205 && data[i+2] > 220) surface++;
    if (data[i+2] - data[i] > 100 && data[i+2] > 145) blue++;
  }
  const sizes = { install:[1080,706], support:[281,879], review:[960,850], popup:[366,540] };
  const [expectedWidth, expectedHeight] = sizes[name.split("-")[0]];
  assert.ok(Math.abs(width-expectedWidth) < 30 && Math.abs(height-expectedHeight) < 125, name+" layout changed");
  assert.ok(surface > width*height*.55 && blue > 150, name + " theme or primary action changed");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " overflow");
  console.log(name,width,height);
}
try {
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
  const ext = worker.url().replace("draft.js","");
  const chart = await ctx.newPage();
  await chart.addScriptTag({path:resolve(dir,"overlay.js")});
  await chart.evaluate(() => {
    const shot = document.createElement("canvas");
    shot.width=1120; shot.height=850;
    const g=shot.getContext("2d"), objects=[];
    for (const x of [0,560]) {
      g.fillStyle=x ? "#131722" : "#ffffff";
      g.fillRect(x,0,560,850);
      for (const [kind,coords] of [["Entry",[[80,260]]],["Exit",[[80,600]]],["Risk",[[150,430],[180,560],[470,300]]]]) {
        objects.push({kind,visible:true,points:coords.map(([dx,y])=>({x:x+dx,y}))});
      }
    }
    window.floeOverlay(document.body,shot.toDataURL(),{objects},(url,state)=>{window.result={url,state}});
  });
  await chart.waitForSelector("[data-save]:enabled");
  const pixel=(png,x,y)=>png.data.toString("hex",4*(png.width*y+x),4*(png.width*y+x)+3);
  for (const mode of ["light","dark","auto"]) {
    await chart.click('[data-tone="'+mode+'"]');
    const preview=PNG.sync.read(await chart.screenshot({path:output+"/chart-"+mode+".png"}));
    for (const x of [0,560]) {
      const light=mode==="auto" ? x===0 : mode==="light";
      assert.equal(pixel(preview,x+80,260),light?"0753aa":"a4d4ff");
      assert.equal(pixel(preview,x+80,600),light?"00654f":"85ebc8");
      assert.equal(pixel(preview,x+250,430),light?"203854":"e1eaff");
      assert.equal(pixel(preview,x+250,560),light?"a51b3d":"ff758b");
      assert.equal(pixel(preview,x+250,300),light?"00654f":"4be2b6");
    }
  }
  const saving=chart.waitForEvent("download");
  await chart.click("[data-save]");
  const exported=PNG.sync.read(readFileSync(await (await saving).path()));
  assert.equal(pixel(exported,250,430),"203854");
  assert.equal(pixel(exported,810,430),"e1eaff");
  await chart.click("[data-apply]");
  assert.deepEqual(await chart.evaluate(async()=>{
    const img=new Image();
    img.src=window.result.url;
    await img.decode();
    const g=document.createElement("canvas").getContext("2d");
    g.drawImage(img,-250,-430);
    return [window.result.state.tone,g.getImageData(0,0,1,1).data[0]<100];
  }),["auto",true]);
  await chart.close();
  const p = await ctx.newPage();
  await p.goto(journal + "/extension");
  await p.locator("#state[data-ready]").waitFor();
  assert.ok(await p.locator("#next-step").isVisible());
  const store = "https://chromewebstore.google.com/detail/floe-recorder-trading-jou/cjbkgacljfcpincgbaflipghafoiadkm";
  assert.equal(await p.locator("#store").getAttribute("href"),store);
  assert.equal(await p.locator("#trouble").isVisible(),false);
  await p.locator("#browser").evaluate(select => {
    select.value="edge";
    select.dispatchEvent(new Event("change"));
  });
  assert.match(await p.locator("#install-tip").innerText(),/other stores/);
  await p.evaluate(() => {
    document.querySelector("#store").addEventListener("click",e=>e.preventDefault());
    document.querySelector("#store").click();
    window.dispatchEvent(new Event("focus"));
  });
  await p.waitForFunction(()=>performance.getEntriesByType("navigation")[0]?.type==="reload");
  await p.locator("#state[data-ready]").waitFor();
  await snapshot(p,"install","main",false);
  await p.emulateMedia({colorScheme:"dark"});
  await snapshot(p,"install-dark","main",true);
  await p.goto(journal + "/support#extension");
  await p.locator("#extension[open]").waitFor();
  assert.equal(await p.locator("#extension a").first().getAttribute("href"),store);
  await p.locator("#extension a[href*=recorder]").last().click();
  await p.locator("[data-search]").fill("missing trade");
  assert.ok(await p.locator("#missing-trades[open]").isVisible());
  await p.locator("[data-search]").fill("zzzznoresults");
  await p.locator("[data-empty] a").click();
  assert.equal(await p.locator("[name=area]:checked").inputValue(),"Recorder");
  await p.setViewportSize({width:375,height:1050});
  for (const mode of ["light","dark"]) {
    await p.emulateMedia({colorScheme:mode});
    await snapshot(p,"support-"+mode,"#contact",mode === "dark");
  }
  await p.locator("#message").fill("Synthetic test");
  await p.locator("#send-report").click();
  await p.getByText(/Delivery unconfirmed/).waitFor();
  assert.equal(await p.locator("#message").inputValue(),"Synthetic test");
  await p.locator("#send-report").click();
  await p.getByText(/Received. Keep ticket/).waitFor();
  assert.equal(reports.length,2);
  assert.deepEqual(reports[0],reports[1]);
  assert.ok(reports[0].message.startsWith("FLOE-"+reports[0].id.slice(0,13).toUpperCase()));
  assert.ok(!reports[0].message.includes("Browser"));
  assert.equal(reports[0].email,null);
  const review = await ctx.newPage();
  await review.goto(ext+"review.html");
  for (const mode of ["light","dark"]) {
    await review.emulateMedia({colorScheme:mode});
    await snapshot(review,"review-"+mode,"main",mode === "dark");
  }
  await review.locator("#sample").click();
  assert.equal(await review.locator("tbody tr").count(),2);
  assert.equal(await review.locator("#send").isVisible(),false);
  assert.deepEqual(await worker.evaluate(()=>chrome.storage.local.getKeys()),[]);
  await review.locator("#source-pick").click();
  await review.keyboard.press("Escape");
  await review.locator("#zone-pick").click();
  await review.locator("#filter").fill("Chicago");
  await review.keyboard.press("Enter");
  assert.equal(await review.locator("#zone").inputValue(),"America/Chicago");
  await review.locator("#account").fill("Sim 01");
  await review.locator("#file").setInputFiles({name:"test.csv",mimeType:"text/csv",buffer:Buffer.from(
    "symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp\nMNQH7,1,2,2,21900,21980,$320.00,12/28/2026 09:31:05,12/28/2026 09:49:07")});
  await review.locator("#preview").click();
  await review.locator("tbody tr").waitFor();

  const popup = await ctx.newPage();
  await popup.setViewportSize({width:366,height:770});
  await popup.goto(ext+"popup.html");
  await popup.locator("#delivery[data-ready=false]").waitFor();
  assert.equal(await popup.locator("#delivery").innerText(),"Journal disconnected");
  await popup.locator("#guide summary").click();
  assert.ok(await popup.locator("#connect-step").isVisible());
  await popup.locator("#guide summary").click();
  await snapshot(popup,"popup-light","body",false);
  const app = await ctx.newPage();
  await app.goto(journal + "/app");
  await app.locator("[data-setup=local]").click();
  await app.emulateMedia({colorScheme:"dark"});
  await app.locator("html[data-look=midnight]").waitFor();
  await app.emulateMedia({colorScheme:"light"});
  await app.locator("html[data-look=frost]").waitFor();
  await app.locator("html[data-trade-receiver=on]").waitFor();
  await app.evaluate(()=>location.hash="connections/TradeSystem");
  await app.locator("[data-recorder] [data-state]").getByText("Connected",{exact:true}).waitFor();
  assert.equal(await app.locator("[data-install]").isVisible(),false);
  assert.equal(await app.locator("[data-recorder] li.done").count(),2);
  assert.equal(await app.locator("[data-update]").isVisible(),false);
  await app.evaluate(()=>new Promise(resolve=>{
    function listen(e){
      if(e.source===window && e.data?.journalPing){
        window.removeEventListener("message",listen);
        resolve();
      }
    }
    window.addEventListener("message",listen);
    window.dispatchEvent(new Event("focus"));
  }));
  assert.equal(await app.locator("[data-recorder] [data-note]").textContent(),"");
  await app.screenshot({path:output+"/recorder-setup.png"});
  const trade = await ctx.newPage();
  await trade.goto(site);
  assert.ok(await popup.evaluate(origin => chrome.runtime.sendMessage({capture:{origin,name:"demo123"}}),site));
  await trade.reload();
  const saved = () => JSON.parse(localStorage.tj_trades || "[]");
  // Wait for the journal's acknowledgement even when background timers are throttled.
  await app.locator("[data-recorder] li.done").nth(2).waitFor({timeout:180000});
  const firstDelivery=await app.evaluate(saved);
  assert.equal(firstDelivery.length,1);
  assert.equal(Number(firstDelivery[0].netPnl),-6.25);
  assert.ok(!(await app.locator("[data-delivery]").innerText()).includes("None this session"));
  await popup.locator("#delivery[data-ready=true]").waitFor();
  await popup.waitForFunction(() => !document.querySelector("#activity").textContent.includes("None"));
  await popup.emulateMedia({colorScheme:"dark"});
  await snapshot(popup,"popup-dark","body",true);
  await app.reload();
  await app.locator("html[data-trade-receiver=on]").waitFor();
  await worker.evaluate(() => chrome.storage.session.remove("lastDelivery"));
  await trade.bringToFront();
  await trade.reload();
  await popup.waitForFunction(async () => !!(await chrome.storage.session.get("lastDelivery")).lastDelivery);
  assert.equal((await app.evaluate(saved)).length,1);
  assert.deepEqual(await worker.evaluate(() => chrome.storage.local.getKeys()),["autoCapture"]);
  // Chromium's native chooser cannot be driven headlessly. Substitute only
  // the directory handle, leaving the real queue and journal bridge in place.
  await review.bringToFront();
  await review.evaluate(()=>{
    window.testFiles=[];
    window.showDirectoryPicker=async()=>({name:"Sim101",values:()=>window.testFiles.values()});
    document.querySelector("#folder").hidden=false;
  });
  await review.locator("#folder").click();
  await review.getByText(/Watching Sim101/).waitFor();
  await review.evaluate(()=>{
    const text="symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp\nMNQH7,1,2,2,21900,21980,$320.00,12/28/2026 09:31:05,12/28/2026 09:49:07";
    window.testFiles.push({kind:"file",name:"demo.csv",getFile:async()=>new File([text],"demo.csv",{lastModified:5})});
  });
  await review.getByText(/1 queued this session/).waitFor();
  await app.waitForFunction(()=>JSON.parse(localStorage.tj_trades||"[]").length===2);
  assert.ok((await app.evaluate(saved)).some(t=>t.instrument==="MNQ" && t.contract==="MNQH7"));
  await review.locator("#folder").click();
  assert.equal(await review.locator("#account").isEnabled(),true);
  await review.evaluate(async()=>{
    const directory=await navigator.storage.getDirectory();
    const options={source:"Tradovate",name:"Sim01",zone:"UTC"};
    await floeFolder.remember({id:"fixture",directory,options,files:[]});
  });
  await review.reload();
  await review.locator("#resume").waitFor();
  await review.locator("#resume").click();
  await review.getByText(/Watching .*Sim01/).waitFor();
  await review.locator("#folder").click();
  await review.locator("#forget").click();
  await review.locator("#resume").waitFor({state:"hidden"});
  assert.equal(await review.evaluate(()=>floeFolder.read()),undefined);
  await trade.bringToFront();
  await trade.evaluate(()=>{
    const table=document.createElement("div");
    table.id="history";
    table.style.cssText="height:340px;overflow:auto;width:650px;font:15px system-ui;margin:60px 20px";
    table.innerHTML=`<div style="height:450px"></div><table><tbody>
      <tr><td>Exit Oct 21, 2025, 9:31 AM EDT</td><td>MNQ 2 qty</td><td>long</td><td><button>Review</button></td></tr>
      <tr><td>Exit Oct 21, 2025, 9:32 AM EDT</td><td>MNQ 2 qty</td><td>long</td><td><button style="padding:8px 14px" id="review-row">Review</button></td></tr>
      </tbody></table><div style="height:400px"></div>`;
    document.body.append(table);
    document.querySelector("#review-row").onclick=()=>{
      const heading=document.createElement("h2");
      heading.textContent="Execution intelligence";
      document.body.append(heading);
    };
  });
  const tabId=await worker.evaluate(async origin=>{
    const [tab]=await chrome.tabs.query({url:origin+"/*"});
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:["guide.js"]});
    return tab.id;
  },site);
  const inspect=async text=>worker.evaluate(async ({tabId,text})=>{
    const [response]=await chrome.scripting.executeScript({target:{tabId},args:[text],func:async value=>{
      const root=chrome.dom.openOrClosedShadowRoot(globalThis.floeGuide);
      const el=s=>root.querySelector(s);
      const wait=async()=>{
        // The bridge itself allows 30 seconds for a background journal to respond.
        for(let i=0;i<650 && el("#paste").disabled;i++)await new Promise(r=>setTimeout(r,50));
      };
      await wait();
      if(value==="jump"){el("#jump").click();value=null}
      if(value){
        el("#account").selectedIndex=el("#account").options.length>1?1:0;
        el("#paste").value=value;
        el("#paste").dispatchEvent(new Event("input"));
        await wait();
      }
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const box=el("#save").getBoundingClientRect();
      return {step:el("#step").textContent,progress:el("#progress").textContent,
        jump:el("#jump").hidden?"":el("#jump").textContent,tip:el("#tip").hidden?"":el("#tip").textContent,
        ring:el("#ring").getBoundingClientRect().top,
        x:box.left+box.width/2,y:box.top+box.height/2,hidden:el("#save").hidden};
    }});
    return response.result;
  },{tabId,text});
  const history="Exit Oct 21, 2025, 9:32 AM EDT MNQ 2 qty long win $7.50";
  const guide=await inspect(history);
  assert.equal(guide.hidden,false,guide.step);
  await trade.mouse.click(guide.x,guide.y);
  await app.waitForFunction(()=>JSON.parse(localStorage.tj_trades||"[]").length===3);
  assert.match((await inspect(null)).progress,/1 of 1 recorded/);
  assert.match((await inspect(null)).jump,/Show Review/);
  const pointed=await inspect("jump");
  assert.equal(pointed.tip,"Click Review");
  assert.ok(Math.abs(pointed.ring+4-(await trade.locator("#review-row").boundingBox()).y)<1);
  await trade.locator("#history").evaluate(el=>el.scrollTop+=50);
  assert.ok(Math.abs((await inspect(null)).ring-pointed.ring+50)<1);
  await trade.screenshot({path:resolve(output,"guide.png")});
  await trade.click("#review-row");
  assert.equal((await inspect(null)).tip,"Copy from here");
  const execution="Entry Oct 21, 2025, 9:30:12 AM EDT\nSymbol\nMNQ\nDirection\nLONG\nQuantity\n2\nEntry\n21000.125\nExit\n21002.25\nP&L\n$7.50\n09:30:12 → 09:32:10 ET";
  const add=await inspect(execution);
  assert.match(add.step,/Add missing details/);
  await trade.mouse.click(add.x,add.y);
  await app.waitForFunction(()=>JSON.parse(localStorage.tj_trades||"[]").some(t=>Number(t.entry)===21000.125));
  assert.equal((await inspect(execution)).hidden,true);
  assert.equal((await inspect(history)).hidden,true);
  assert.equal((await app.evaluate(saved)).length,3);
  // Trades can append a leg count to the symbol, then remove it on redraw.
  await trade.evaluate(() => document.body.insertAdjacentHTML("beforeend",
    '<table id="closes"><thead><tr><th>Date / time</th><th>Symbol</th><th>Dir</th><th>P&L</th></tr></thead>' +
    '<tbody><tr><td>Exit Dec 28, 2025, 2:02 PM EST</td><td>MNQ2<br>2 qty</td><td>long</td><td>$294.00</td></tr></tbody></table>'));
  await app.waitForFunction(()=>JSON.parse(localStorage.tj_trades||"[]").some(t=>t.instrument==="MNQ" && Number(t.netPnl)===294));
  await popup.waitForFunction(async () => (await chrome.storage.local.getKeys()).length === 1);
  await worker.evaluate(() => chrome.storage.session.remove("lastDelivery"));
  await trade.locator("#closes td").nth(1).evaluate(el=>el.innerHTML="MNQ<br>2 qty");
  await popup.waitForFunction(async () => !!(await chrome.storage.session.get("lastDelivery")).lastDelivery);
  assert.equal((await app.evaluate(saved)).length,4);
  assert.deepEqual(errors,[]);
  console.log("Browser checks passed");
} finally {
  await ctx.close();
}
