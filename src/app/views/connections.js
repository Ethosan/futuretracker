import { recorderStore, publishedRecorder, recorderUpdate } from "../recorder-release.js";
import { setupExecution } from "./execution.js";
import {updateCapture} from "../capture-health.js";
import { getStore } from "../../state.js";
import { app, journalKey, ensureHeaders, refreshTrades } from "../store.js";
import { esc, icon, usd, toast } from "../ui.js";
import { setupHistory } from "../../import-history.js";
import { tradeToRow } from "../../trade.js";
import { receive, details, receiver, onReceiver, checkExtension, setReceiving } from "../receiver.js";
import { reportFor, detectReport, reportKey } from "../../../extension/reports.js";
import { projectLogin, tradovate, tradovateFeed, reconcile } from "../feeds.js";
import { platformBadge } from "../marks.js";
import "./connections.css";

const sources = {
  Tradovate:["TR","Performance CSV","Trading through TradingView? Export Performance from the Tradovate account that filled the order."],
  TradingView:["TV","Paper trading","Export Account History for paper trades in your device time zone. For broker trades, choose the account that filled the order."],
  NinjaTrader:["NT","Trade Performance","Export the Trades grid for a single account. Include entry and exit prices and times."],
  ProjectX:["TX","TopstepX · API or file","Use a TopstepX trades export or connect an active API account."],
  TradeSystem:["TS","Paste a Trades page","Copy the entire Trades page, including the last row. Paste one page at a time. For prices and entry time, paste an individual Execution with its replay times."],
  Closed:["+","Other platforms","Import closed trades or individual fills. For executions, include the full position from the first fill through the last close."]
};
const labels={Tradovate:"Tradovate",TradingView:"TradingView",ProjectX:"TopstepX",Closed:"Other platforms",FIFO:"Executions",CSV:"Fill pairs",NinjaTrader:"NinjaTrader",TradeSystem:"TradeSystem"};
const link=(source,title)=>'<a class="cx-btn" href="#connections/'+source+'">'+title+'</a>';
const button=(action,title,primary=false)=>'<button type="button" class="cx-btn'+(primary?' primary':'')+'" data-do="'+action+'">'+title+'</button>';
const jobs=new Set();
const live=location.origin==="https://floejournal.com";
const valid=job=>jobs.has(job) && !app.demo && job.store===getStore() && job.key===journalKey();
const stamp=()=>new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
function reportHealth(){
  updateCapture({paused:[...jobs].some(j=>valid(j) && j.paused),
    waiting:app.demo?0:receiver.pending,error:!app.demo && receiver.on && !!receiver.note});
}
onReceiver(reportHealth);
function activity(){
  reportHealth();
  const box=document.querySelector("[data-activity]");
  if(!box)return;
  box.innerHTML=[...jobs].map((j,i)=>'<div class="cx-job"><div><strong>'+esc(j.title)+'</strong><p>'+esc(j.status)+'</p></div><div class="cx-row">'+
    (j.busy?"":button("sync"+i,j.paused?"Resume":"Sync now"))+(!j.paused?button("pause"+i,"Pause"):"")+button("stop"+i,"Stop")+'</div></div>').join("");
  [...jobs].forEach((j,i)=>{
    const bind=(name,fn)=>box.querySelector('[data-do="'+name+i+'"]')?.addEventListener("click",fn);
    bind("sync",()=>{j.paused=false;poll(j)});
    bind("pause",()=>{j.paused=true;j.status="Paused";activity()});
    bind("stop",()=>{jobs.delete(j);activity()});
  });
}
async function poll(job){
  if(!valid(job)){jobs.delete(job);activity();return}
  if(job.busy || job.paused)return;
  job.busy=true;
  job.status="Checking closes…";
  activity();
  try{
    const {pairs,skipped}=await job.load();
    if(!valid(job)||job.paused)return;
    const current=new Set(pairs.map(reportKey));
    for(const id of job.seen)if(!current.has(id))
      throw Error("A previously reported close is missing. Check your broker statement.");
    const {fresh,conflicts}=reconcile(pairs,app.trades);
    if(conflicts.length || skipped)throw Error("Review unmatched or changed fills before resuming.");
    const incoming=fresh.filter(f=>!job.seen.has(reportKey(f.row)));
    const {count}=incoming.length?await receive(incoming.map(f=>f.row)):{count:0};
    job.seen=current;
    if(!job.paused)job.status=stamp()+" · "+count+" new · Checking every minute";
  }catch(e){
    job.paused=true;
    job.status="Paused · "+e.message;
  }finally{job.busy=false;activity()}
}
setInterval(()=>{for(const j of jobs)poll(j)},60000);
addEventListener("pagehide",()=>{jobs.clear();reportHealth()});
function recorderStatus(){
  const box=document.querySelector("[data-recorder]");
  if(!box)return;
  const {installed,on,wanted,pending,last,note}=receiver;
  const connected=Boolean(installed);
  const status=connected ? (on ? "Connected" : "Paused") : receiver.delayed ? "No response" : "Not detected";
  const time=last ? new Date(last).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "None this session";
  box.querySelector("[data-state]").textContent=status+(recorderUpdate(installed) ? " · Update available" : "");
  box.querySelector("[data-delivery]").textContent=connected
    ? "Version "+installed+" · "+pending+" waiting · Last delivery: "+time
    : (receiver.delayed ? "Recorder has not replied. Check again or refresh after saving edits." : "Already installed? Refresh this tab after saving any edits.")+" Last delivery: "+time;
  box.querySelector("[data-note]").textContent=note;
  box.querySelector("[data-install]").hidden=connected || receiver.delayed;
  box.querySelector("[data-update]").hidden=!recorderUpdate(installed);
  box.querySelector('[data-do="enable"]').hidden=wanted;
  const steps=box.querySelectorAll("li");
  [connected || receiver.delayed,connected && on,Boolean(last)].forEach((done,i)=>{
    steps[i].classList.toggle("done",done);
    steps[i].querySelector("span").textContent=done ? "Done" : String(i+1);
  });
}
onReceiver(recorderStatus);

function recorderPanel(){
  if(app.demo)return "";
  return `<details class="cx-recorder" data-recorder>
    <summary>Floe Recorder <span data-state></span></summary>
    <p data-delivery role="status"></p><p data-note></p>
    <p data-update hidden>Version ${publishedRecorder} is available. Chrome updates store installs automatically. <a href="${recorderStore}" target="_blank" rel="noopener">View release</a></p>
    <ol>
      <li><span></span>Install Recorder in this desktop browser profile.</li>
      <li><span></span>Enable receiving and keep this journal open.</li>
      <li><span></span>Send a trade from Recorder. Review a report or start authorized TradeSystem capture.</li>
    </ol>
    <div class="cx-row">
      <a class="cx-btn primary" data-install href="/extension" target="_blank" rel="noopener">Get Recorder</a>
      ${button("enable","Receive trades")}${button("check","Check again")}
    </div>
    <p><a href="/support#extension" target="_blank" rel="noopener">Troubleshoot Recorder</a> · <a href="/support?area=recorder#contact" target="_blank" rel="noopener">Report a bug</a></p>
  </details>`;
}

// Past trades, pasted or from files. The ids (ts-*) are the ones setupHistory works with on both layouts.
const pastTrades=`<section id="source-ts" class="cx-history"><h2>Past trades</h2>
  <p>Paste rows from Trade Explorer or add files, one account at a time. Trades you already have are skipped.</p>
  <div class="cx-fields"><label>Account ID<input id="ts-name" maxlength="64" autocomplete="off" placeholder="Same ID as automatic capture"></label></div>
  <div class="cx-fields"><label>Trades<textarea id="ts-rows" rows="4" placeholder="Paste complete rows"></textarea></label></div>
  <div class="cx-row"><button type="button" class="cx-btn" id="ts-open">Add files</button><input type="file" id="ts-files" accept=".txt,.tsv,.csv" multiple hidden>
  <button type="button" class="cx-btn" id="ts-clear" hidden>Clear files</button><output id="ts-files-info"></output></div>
  <div class="cx-fields"><label>From<input id="ts-from" type="date"></label><label>Through<input id="ts-to" type="date"></label></div>
  <button type="button" class="cx-btn" id="ts-reset" hidden>All dates</button>
  <details><summary>Supported formats</summary><p>Complete English Trade Explorer or Trades rows, as text or TSV, one page per file. For CSV, use this header with Eastern exit times.</p>
  <pre>symbol,side,day,time,qty,pnl\nMES,SHORT,2026-07-14,09:04:03,1,-6.25</pre></details>
  <output id="ts-preview" aria-live="polite"></output><progress id="ts-progress" aria-label="Import progress" hidden></progress><output id="ts-result" role="status"></output>
  <div class="cx-row"><button type="button" class="cx-btn primary" id="ts-import" disabled>Import all historical trades</button><button type="button" class="cx-btn" id="ts-cancel" hidden>Stop after this batch</button></div></section>`;

export function renderConnections(root,arg){
  const selected=Object.hasOwn(sources,arg)?arg:"Tradovate";
  const key=journalKey(),store=app.demo?null:getStore();
  let revision=0;
  const device=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [,,hint]=sources[selected];
  const direct=live && !app.demo;
  root.innerHTML=`<div class="connections ${arg?"cx-detail":""}">
    <div class="topbar"><div><h1>Connections</h1></div><a class="chip" href="#trades">Trades</a></div>
    ${recorderPanel()}
    <div data-activity aria-live="polite"></div>
    <div class="cx-grid"><nav aria-label="Trading platforms"><h2>Choose a platform</h2>
    ${Object.entries(sources).map(([id,[initials,method]])=>`<a href="#connections/${id}" ${id===selected?'aria-current="true"':""}>${platformBadge(id,initials)}<span>${labels[id]}<small>${id==="Closed"?"Closed trades or executions":method}</small></span>${icon("chev")}</a>`).join("")}
    </nav><article>
    <a class="cx-back" href="#connections">‹ &nbsp; All platforms</a>
    <h2>${labels[selected]}</h2><p>${hint}</p>
    ${selected==="TradingView"?link("Tradovate","I trade through Tradovate"):""}
    <div data-broker></div>
    ${selected==="TradeSystem"?`<form data-execution></form>${pastTrades}<h2>Automatic capture</h2><p>Use Recorder only with TradeSystem authorization. Keep this journal open.</p>`:`
    <form data-file>
    <label class="cx-drop">${icon("trades")} <strong data-filename>Choose a report</strong><small>CSV or TSV · One account · Up to 5 MB</small><input type="file" accept=".csv,.tsv,.txt" required></label>
    <div data-format class="cx-row"></div>
    <div class="cx-fields"><label>Account<input name="account" required placeholder="Account label" maxlength="64"></label>
    <label>Report time zone<input name="zone" list="cx-zones" required placeholder="Choose a zone" value="${selected==="TradingView"?esc(device):""}" ${selected==="TradingView"?"readonly":""}></label></div>
    <datalist id="cx-zones">${[...new Set([device,"UTC","America/Chicago","America/New_York",...Intl.supportedValuesOf?.("timeZone")||[]])].map(z=>'<option value="'+esc(z)+'"></option>').join("")}</datalist>
    <button class="cx-btn primary">Preview trades</button></form>
    <p>Files stay in your browser. Only confirmed trades go to your journal. <a href="/extension" target="_blank" rel="noopener">Watch a folder with Recorder</a></p>`}
    <div data-message role="status"></div><div data-review></div>
    </article></div></div>`;
  const $=s=>root.querySelector(s);
  const click=(name,fn)=>$('[data-do="'+name+'"]')?.addEventListener("click",fn);
  const msg=text=>$("[data-message]").textContent=text;
  const panel=$("[data-broker]"),review=$("[data-review]");
  const active=()=>root.isConnected && getStore()===store && journalKey()===key;
  const run=async (el,fn)=>{
    el.disabled=true;msg("Working…");
    try{await fn();if($("[data-message]").textContent==="Working…")msg("")}
    catch(e){msg(e.message || "Check your connection and retry.")}
    finally{el.disabled=false}
  };
  activity();
  recorderStatus();
  if(selected==="TradeSystem" && !app.demo) $("[data-recorder]").open=true;
  click("check",()=>checkExtension());
  click("enable",()=>{setReceiving(true);checkExtension()});
  function preview({pairs,skipped=0,duplicates=0,issues=[]},job){
    const {fresh,duplicate,conflicts}=reconcile(pairs,app.trades);
    const problem=skipped+issues.length+conflicts.length;
    const total=fresh.reduce((sum,f)=>sum+f.trade.netPnl,0);
    review.innerHTML=`<h2>Review closes</h2><p>${fresh.length} new · ${duplicate+duplicates} already seen · ${problem} need review</p>
      ${problem?'<p>'+esc(issues[0]||"Unmatched or changed fills were excluded. Check the broker report.")+'</p>':""}
      <div class="cx-scroll">${fresh.map(({trade:t})=>`<div><span>${esc(t.instrument)+(t.contract?" · "+esc(t.contract):"")} · ${t.dir} × ${t.contracts}<small>${esc(t.account)} · ${esc(t.date)} ${t.exitTime}</small></span>${app.hideMoney?"":usd(t.netPnl)}</div>`).join("")}</div>
      ${fresh.length&&!app.hideMoney?`<p>Reported P&amp;L ${usd(total)} · May exclude fees</p>`:""}
      ${app.demo?"Preview only in demo mode.":'<div class="cx-row">'+(fresh.length?button("save","Import "+fresh.length,true):"")+(job&&!problem?button("auto",fresh.length?"Import & start sync":"Start sync",true):"")+'</div>'}
      ${job?"<p>Sync checks every minute while this page stays open. Reloading ends sync.</p>":""}`;
    review.scrollIntoView({block:"nearest"});
    for(const action of ["save","auto"])click(action,async()=>{
      if(!active()||app.demo)return;
      const saving=++revision;
      review.replaceChildren();
      msg("Saving…");
      try{
        const result=await receive(fresh.map(f=>f.row));
        if(!active() || saving!==revision)return;
        if(action==="auto"){
          for(const prev of jobs)if(prev.title===job.title)jobs.delete(prev);
          jobs.add({...job,key,store,seen:new Set(pairs.map(reportKey)),status:stamp()+" · Checking every minute"});
          activity();
        }
        msg(result.count+" imported. "+(action==="auto"?"Sync started.":"Your journal is up to date."));
        review.innerHTML='<a class="cx-btn" href="#trades">View trades</a>';
      }catch{msg("Save interrupted. Preview again to check which trades were saved.")}
    });
  }
  if(selected==="TradeSystem")setupHistory({
    $:id=>$("#"+id),toast,getStore,
    state:{get trades(){return app.trades}},
    enabled:()=>app.loaded && !app.demo,
    hideMoney:()=>app.hideMoney,
    prepare:async trades=>{await ensureHeaders();return trades.map(t=>tradeToRow(details(t)))},
    render:refreshTrades
  });
  if(selected==="TradeSystem")setupExecution($("[data-execution]"),store,active);
  const form=$("[data-file]");
  if(form){
    let source=selected,text="";
    const {account,zone}=form.elements;
    form.oninput=()=>{revision++;review.replaceChildren();msg("")};
    const formats=()=>{
      if(selected!=="Closed")return;
      $("[data-format]").innerHTML=["Closed","FIFO","CSV"].map(id=>button(id,id==="Closed"?"Closed trades":labels[id],source===id)).join("");
      for(const id of ["Closed","FIFO","CSV"])click(id,()=>{source=id;form.oninput();formats()});
    };
    formats();
    const picker=$('input[type="file"]');
    picker.onchange=()=>run(picker,async()=>{
      text="";
      const file=picker.files[0];
      if(!file)return;
      $("[data-filename]").textContent=file.name;
      if(file.size>5*1024*1024)throw Error("Split large files into reports under 5 MB.");
      const raw=await file.text();
      const found=detectReport(raw);
      if(found.source && found.source!==selected && !(selected==="Closed" && ["FIFO","Closed","Tradovate"].includes(found.source)))
        throw Error("Choose "+labels[found.source]+" for this report.");
      if(selected==="Closed"){source=found.source==="Tradovate"?"CSV":found.source||"Closed";formats()}
      account.value=found.name;account.readOnly=!!found.name;
      if(selected!=="TradingView")zone.value=found.utc?"UTC":"";
      text=raw;
    });
    form.onsubmit=e=>{
      e.preventDefault();
      run(e.submitter,()=>{
        revision++;
        if(!text)throw Error("Choose a matching report first.");
        preview(reportFor(text,{source,name:account.value.trim(),zone:zone.value.trim()}));
      });
    };
  }
  function connected(feed){
    panel.innerHTML=`<h3>Choose an account</h3>${feed.environment?"<p>Tradovate · "+(feed.environment==="demo"?"Demo":"Live")+" · Select a date range, then an account.</p>":""}<div class="cx-row">${feed.accounts.map((a,i)=>button("account"+i,esc(a.name))).join("")||"No active accounts."}</div>
      <div class="cx-row">${[1,7,30].map(d=>button("days"+d,d===1?"24 hours":d+" days",d===7)).join("")}</div>${button("disconnect","Disconnect")}`;
    let days=7;
    for(const d of [1,7,30])click("days"+d,e=>{
      revision++;days=d;review.replaceChildren();
      for(const b of e.target.parentElement.children)b.classList.toggle("primary",b===e.target);
    });
    feed.accounts.forEach((a,i)=>click("account"+i,e=>run(e.target,async()=>{
      review.replaceChildren();
      const attempt=++revision;
      const start=new Date(Date.now()-days*86400000).toISOString();
      const job={source:selected,title:labels[selected]+" · "+(feed.environment?feed.environment+" · ":"")+a.name,load:()=>feed.load(a,start)};
      const report=await job.load();
      if(attempt===revision && active() && panel.contains(e.target))preview(report,job);
    })));
    click("disconnect",e=>run(e.target,async()=>{
      revision++;
      for(const j of jobs)if(j.source===selected)jobs.delete(j);
      activity();review.replaceChildren();
      if(selected==="Tradovate")await tradovate("stop");
      renderConnections(root,selected);
    }));
  }
  if(selected==="Tradovate"){
    panel.innerHTML="<p>Direct sync unavailable. Use a Performance report or Recorder.</p>";
    if(direct)tradovate("status").then(data=>{
      if(!active()||!data.enabled)return;
      if(data.connected)return connected(tradovateFeed(data));
      panel.innerHTML='<p>Sign in with Tradovate. Access can renew for up to 12 hours. Disconnect here to end the session.</p><div class="cx-row">'+button("live","Connect live",true)+button("demo","Connect demo")+'</div>';
      for(const environment of ["live","demo"])click(environment,e=>run(e.target,async()=>{
        const {url}=await tradovate("start",{environment});
        if(new URL(url).origin==="https://trader.tradovate.com")location.assign(url);
      }));
    }).catch(()=>{
      if(!active())return;
      panel.innerHTML="<p>Couldn’t verify your Tradovate session. You can still import a Performance report.</p>"+button("clear","Disconnect Tradovate");
      click("clear",e=>run(e.target,async()=>{
        for(const j of jobs)if(j.source==="Tradovate")jobs.delete(j);
        activity();
        await tradovate("stop");
        renderConnections(root,selected);
      }));
    });
  }
  if(selected==="ProjectX" && direct){
    panel.innerHTML=button("api","Connect TopstepX");
    click("api",()=>{
      panel.innerHTML=`<form autocomplete="off" method="post"><p>Sent directly to TopstepX. Floe only reads executions and account details. Use a dedicated API key.</p>
      <div class="cx-fields"><label>Username<input name="user" required></label><label>API key<input name="secret" autocomplete="off" type="password" required></label></div>
      <button class="cx-btn primary">Find accounts</button></form>`;
      panel.querySelector("form").onsubmit=e=>{
        e.preventDefault();
        const {user,secret}=e.target.elements;
        run(e.submitter,async()=>{
          const login=projectLogin(user.value.trim(),secret.value.trim());
          secret.value="";
          connected(await login);
        });
      };
    });
  }
}
