import { detectReport, reportFor, reportKey, folderSession } from "./reports.js";

const el = id => document.getElementById(id);
const form = el("settings"), table = document.querySelector("tbody");
const money = new Intl.NumberFormat("en-US", { style:"currency", currency:"USD" });
const dialog = el("chooser");
const search = el("filter");
const options = el("options");
const zones = [...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, "America/Chicago", "America/New_York", "UTC", ...Intl.supportedValuesOf("timeZone")])];
function refreshHelp(){
  el("zone-pick").parentElement.hidden=el("source").value==="TradingView";
  el("account").placeholder=el("source").value==="NinjaTrader"?"Exact account, e.g. Sim101":"e.g. Sim 01";
  el("report-help").textContent={
    FIFO:"Use complete, flat-to-flat fills for one account. FIFO matches oldest fills first. P&L is gross before fees. Do not mix with other imports of the same trades.",
    Closed:"Choose USD trades with unique trade IDs, exact contracts, entry and exit times, prices, size, side and P&L.",
    ProjectX:"Export Trades from a single account. Time offsets in the file take priority. P&L is shown as reported, without subtracting fees again.",
    NinjaTrader:"Use the English Trades grid, USD and the account name printed in your report.",
    TradingView:"For Paper Trading only. Use USD Balance History in device-local time. Connected traders should use their broker’s report.",
  }[el("source").value] || "Use one account per report and the same label for repeat imports.";
}
function picker(id, title, items) {
  const field = el(id);
  const trigger = el(id + "-pick");
  trigger.onclick = () => {
    el("choice-title").textContent = title;
    search.hidden = items.length < 10;
    search.value = "";
    const render = () => {
      options.replaceChildren();
      for (const [key, label] of items) {
        if (!label.toLowerCase().includes(search.value.trim().toLowerCase().replaceAll("_"," "))) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-pressed", String(field.value === key));
        button.onclick = () => {
          field.value = key;
          delete field.dataset.detected;
          trigger.firstElementChild.textContent = label;
          refreshHelp();
          reset();
          dialog.close();
        };
        options.append(button);
      }
      if (!options.childElementCount) options.textContent = "No matches. Try a city or region.";
    };
    search.oninput = render;
    render();
    dialog.showModal();
    if (search.hidden) options.querySelector('[aria-pressed=true]')?.focus();
    else search.focus();
  };
}
const sources=[["Tradovate","Tradovate"],["TradingView","TradingView Paper"],["NinjaTrader","NinjaTrader Trades"],["ProjectX","TopstepX / ProjectX"],["Closed","Other closed trades"],["FIFO","Executions · FIFO"],["CSV","Other paired CSV"]];
picker("source","Report type",sources);
picker("zone","Report time zone",zones.map(zone => [zone,zone.replaceAll("_"," ")]));
el("cancel").onclick = () => dialog.close();
dialog.onkeydown = event => {
  const list = [...options.children];
  if (!list.length) return;
  if (event.target === search && event.key === "Enter") {
    event.preventDefault();
    list[0].click();
    return;
  }
  if (!["ArrowDown","ArrowUp"].includes(event.key)) return;
  event.preventDefault();
  const index = list.indexOf(document.activeElement);
  list[index < 0 ? 0 : (index + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus();
};

let pairs = [], boxes = [], revision = 0;
function reset() {
  revision++;
  isSample=false;
  el("send").hidden=false;
  pairs = [];
  boxes = [];
  table.replaceChildren();
  el("result").hidden = true;
  for (const id of ["status","issues","error"]) el(id).textContent = "";
}
form.oninput = reset;

function totals() {
  const chosen = pairs.filter((_,i) => boxes[i].checked);
  el("all").checked = chosen.length === pairs.length;
  el("all").indeterminate = chosen.length > 0 && chosen.length < pairs.length;
  el("send").disabled = !chosen.length;
  el("send").textContent = "Queue " + chosen.length + (chosen.length === 1 ? " close" : " closes");
  el("amount").textContent = "Selected P&L   " + money.format(chosen.reduce((sum,r) => sum + r.pnl, 0));
}
el("all").onchange = () => {
  for (const box of boxes) box.checked = el("all").checked;
  totals();
};
table.onchange = totals;

form.onsubmit = event => {
  event.preventDefault();
  preview(false);
};
async function preview(demo) {
  reset();
  isSample=demo;
  el("send").hidden=demo;
  const request = revision;
  try {
    if (!demo && el("source").value !== "TradingView" && !el("zone").value) {
      el("zone-pick").focus();
      throw Error("Choose the time zone printed on the report.");
    }
    const file = el("file").files[0];
    if (!demo && file.size > 4000000) throw Error("Choose a CSV under 4 MB.");
    const text = demo ?
      "symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp\nMNQH7,1,2,2,21900,21980,320,12/28/2026 09:31:05,12/28/2026 09:49:07\nMESZ6,3,4,1,6020,6012,-40,12/14/2026 10:17:00,12/14/2026 10:12:20"
      : await file.text();
    if (request !== revision) return;
    const zone = demo?"America/Chicago":el("source").value==="TradingView" ? undefined : el("zone").value;
    el("error").textContent = "";
    const report = reportFor(text,demo?{source:"Tradovate",name:"Demo",zone}:config());
    pairs = report.pairs;
    el("status").textContent = pairs.length + " ready · " + report.duplicates + " duplicates in file · " + report.issues.length + " skipped";
    if(demo)el("status").textContent="Sample only · Chicago time · Nothing is sent to your journal.";
    el("issues").textContent = report.issues.join("\n");
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone:zone, dateStyle:"short",timeStyle:"medium",hourCycle:"h23" });
    for (const r of pairs) {
      const tr = table.insertRow();
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = true;
      box.setAttribute("aria-label","Include " + r.symbol + " " + fmt.format(r.observed));
      boxes.push(box);
      tr.insertCell().append(box);
      const cell = (value, detail) => {
        const td = tr.insertCell();
        td.textContent = value;
        if (detail) td.append(Object.assign(document.createElement("small"),{textContent:detail}));
        return td;
      };
      cell(r.instrument, r.symbol);
      cell(r.side + " × " + r.qty);
      const long = r.bought < r.sold;
      if(r.kind==="paper") cell(r.entry,"Average entry");
      else cell(long ? r.buy : r.sell,fmt.format(Math.min(r.bought,r.sold)));
      cell(r.kind==="paper" ? r.exit : long ? r.sell : r.buy,fmt.format(r.observed));
      cell(money.format(r.pnl),r.provider==="FIFO"?"Gross":r.reportedFee!==undefined?"Fee reported "+money.format(r.reportedFee):"").className = r.pnl < 0 ? "loss" : "gain";
    }
    totals();
    el("result").hidden = !pairs.length;
    if(demo)el("status").scrollIntoView({block:"center"});
  } catch (err) {
    el("error").textContent = err.message;
  }
};

el("send").onclick = async () => {
  const chosen = pairs.filter((_,i) => boxes[i].checked);
  if (isSample || !chosen.length) return;
  const controls = [...form.elements, ...boxes, el("all"), el("send"), el("folder"), sample, resume];
  controls.forEach(c => c.disabled = true);
  try {
    const added = await enqueue(chosen);
    reset();
    el("status").textContent = added + " queued · " + (chosen.length-added) + " already pending. Open the journal to check delivery.";
  } catch (err) {
    el("error").textContent = "Could not queue fills. " + err.message;
  } finally {
    controls.forEach(c => c.disabled = false);
  }
};

function config() {
  return {source:el("source").value,name:el("account").value.trim(),zone:el("zone").value};
}
async function enqueue(chosen,active=()=>true) {
  return navigator.locks.request("recorder-pairs",async()=>{
    const entries=Object.fromEntries(chosen.map(r=>[reportKey(r),r]));
    const pending=await chrome.storage.local.get(Object.keys(entries));
    for(const [key,old] of Object.entries(pending)){
      if(["symbol","qty","buy","sell","bought","sold","pnl"].some(f=>entries[key][f]!==old[f]))
        throw Error("A pending trade has different details. Check the report time zone.");
      delete entries[key];
    }
    if(!active())return 0;
    const count=Object.keys(entries).length;
    if(count)await chrome.storage.local.set(entries);
    return count;
  });
}

const watch=el("folder"),info=el("folder-info");
let session,timer;
watch.hidden=!window.showDirectoryPicker;
if(watch.hidden)info.textContent="Folder access is unavailable in this browser. Choose a CSV above.";
function stopFolder(){
  clearInterval(timer);
  session?.stop();
  session=null;
  sample.disabled=remember.disabled=false;
  showResume();
  for(const control of form.elements)control.disabled=false;
  watch.textContent="Watch folder";
  info.textContent="Stopped. No further files will be read.";
}
window.addEventListener("pagehide",stopFolder);
watch.onclick=async()=>{
  if(session)return stopFolder();
  if(isSample)reset();
  const options=config();
  if(!/^[\w][\w .-]{0,63}$/.test(options.name))return el("account").focus();
  if(options.source!=="TradingView" && !options.zone)return el("zone-pick").click();
  reset();
  try {
    const directory=await window.showDirectoryPicker({mode:"read"});
    if(session)return;
    let id;
    if(remember.checked){
      const record={id:crypto.randomUUID(),directory,options};
      await floeFolder.remember(record);
      savedFolder=record;
      id=record.id;
    }
    await startFolder(directory,options,id);
  }catch(err){if(err.name!=="AbortError")el("error").textContent=err.message}
};
async function startFolder(directory,options,id,files){
    for(const control of form.elements)control.disabled=true;
    sample.disabled=remember.disabled=true;
    const current=session=folderSession(directory,options,enqueue,files);
    showResume();
    let last=JSON.stringify(files);
    watch.textContent="Stop watching";
    const tick=async()=>{
      try{
        const result=await current.poll();
        if(current!==session || !result)return;
        if(id && JSON.stringify(result.files)!==last){
          last=JSON.stringify(result.files);
          savedFolder.files=result.files;
          await floeFolder.update(id,result.files);
          if(session!==current)return;
        }
        info.textContent="Watching "+directory.name+" · "+options.name+" · "+result.total+" queued this session"+(result.waiting?(options.source==="FIFO"?" · Waiting for complete, flat reports":" · Checking updates…"):"");
      }catch(err){
        if(session!==current)return;
        stopFolder();
        el("error").textContent="Folder paused. "+err.message+" Import missed files manually before restarting.";
      }
    };
    timer=setInterval(tick,2500);
    await tick();
}
const sample=el("sample");
let isSample=false;
function applySource(source){
  const entry=sources.find(([key])=>key===source);
  if(!entry)return;
  el("source").value=source;
  el("source-pick").firstElementChild.textContent=entry[1];
  refreshHelp();
}
function applyZone(zone){
  el("zone").value=zone;
  el("zone-pick").firstElementChild.textContent=zone.replaceAll("_"," ")||"Choose a time zone";
}
el("file").onchange=async()=>{
  reset();
  const request=revision, file=el("file").files[0];
  if(!file || file.size>4000000)return;
  try{
    const detected=detectReport(await file.text());
    if(request!==revision)return;
    if(detected.source && !(detected.source==="Tradovate" && el("source").value==="CSV"))applySource(detected.source);
    if(detected.name || el("account").dataset.detected===el("account").value){
      el("account").value=detected.name;
      el("account").dataset.detected=detected.name;
    }
    if(el("zone").dataset.detected){
      applyZone("");
      delete el("zone").dataset.detected;
    }
    if(detected.utc && !el("zone").value){
      applyZone("UTC");
      el("zone").dataset.detected="yes";
    }
    if(!el("account").value.trim()){
      el("status").textContent="Enter the account label for this report.";
      el("account").focus();
    }else if(el("source").value!=="TradingView" && !el("zone").value){
      el("status").textContent="Choose the time zone used in your report.";
    }else form.requestSubmit();
  }catch(error){if(request===revision)el("error").textContent=error.message}
};
sample.onclick=()=>preview(true);
const resume=el("resume"),forget=el("forget"),remember=el("remember");
let savedFolder;
function showResume(){
  resume.hidden=forget.hidden=!savedFolder||!!session;
  if(savedFolder)resume.textContent="Resume "+savedFolder.options.name+" · "+savedFolder.directory.name;
}
forget.onclick=async()=>{
  await floeFolder.forget(savedFolder.id);
  savedFolder=null;
  remember.checked=false;
  showResume();
  info.textContent="Saved folder removed from this browser.";
};
async function reconnect(prompt){
  if(!savedFolder || session)return;
  const {directory,options,files,id}=savedFolder;
  const request=revision;
  try{
    const allowed=prompt?await directory.requestPermission({mode:"read"}):await directory.queryPermission({mode:"read"});
    if(session || request!==revision || savedFolder?.id!==id)return;
    if(allowed!=="granted"){
      info.textContent="Choose Resume and allow read access to reconnect this folder.";
      return;
    }
    reset();
    applySource(options.source);
    applyZone(options.zone);
    el("account").value=options.name;
    el("file").value="";
    remember.checked=true;
    await startFolder(directory,options,id,files);
  }catch{info.textContent="Can’t reopen that folder. Choose Watch folder to reconnect."}
}
resume.onclick=()=>reconnect(true);
el("remember-wrap").hidden=watch.hidden;
if(!watch.hidden)floeFolder.read().then(record=>{
  if(!record||session)return;
  savedFolder=record;
  showResume();
  if(location.hash==="#resume" && !revision){
    history.replaceState(null,"",location.pathname);
    reconnect(false);
  }
}).catch(()=>{el("remember-wrap").hidden=true});

window.addEventListener("hashchange",async()=>{
  if(location.hash!=="#resume")return;
  history.replaceState(null,"",location.pathname);
  if(session)return;
  savedFolder=await floeFolder.read();
  showResume();
  await reconnect(false);
});
