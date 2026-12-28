import { getStore } from "../../state.js";
import { tradeToRow } from "../../trade.js";
import { writeHistory } from "../../import-history.js";
import { app, journalKey, ensureHeaders, refreshTrades } from "../store.js";
import { accountName } from "../model.js";
import { parseTradePaste, newExecutions, displayPrice } from "../execution.js";
import { details } from "../receiver.js";
import { esc, usd, toast, openSheet } from "../ui.js";

function preview(parsed, fresh) {
  const {trades,page,source,range}=parsed;
  const money=n=>app.hideMoney?"Hidden":usd(n);
  if (!page) {
    const t=trades[0];
    return `<h3>${esc(t.instrument)} · ${t.dir} × ${t.contracts} · ${money(t.netPnl)}</h3>
      <p>${displayPrice(t.entry)} → ${displayPrice(t.exit)}<br>${esc(t.date)} · ${t.entryTime} → ${t.exitTime||"Exit time missing"} · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}</p>`;
  }
  const net=rows=>money(rows.reduce((sum,t)=>sum+t.netPnl,0));
  return `<h3>${trades.length} trades · ${net(trades)}</h3>
    <p>${range?esc(range)+"<br>":""}${source?"Copied from "+esc(source)+"<br>":""}
    ${fresh.length} new · ${trades.length-fresh.length} already logged${fresh.length && fresh.length<trades.length?" · "+net(fresh)+" new":""}</p>
    <p>Exit times and reported P&amp;L only. Entry times and prices stay blank.</p>
    <details><summary>Review exits</summary><div class="cx-scroll">
    ${trades.map(t=>`<div><span>${esc(t.date)} · ${esc(t.exitTime)}<br>${esc(t.instrument)} · ${t.dir} × ${t.contracts}</span>
      <span>${fresh.includes(t)?money(t.netPnl):"Already logged"}</span></div>`).join("")}</div></details>`;
}

export function setupExecution(form,store,active,onSaved){
  form.innerHTML=`
    ${app.accounts.length ? `<div class="cx-fields"><label>Save to account<select required name="destination">
      ${app.accounts.length>1?'<option value="">Choose an account</option>':""}
      ${app.accounts.map(a=>'<option value="'+esc(a.label)+'">'+esc(accountName(a) === a.label ? a.label : accountName(a)+' · '+a.label)+'</option>').join("")}</select></label></div>`:'<p><a href="#accounts">Add an account</a> to save trades.</p>'}
    <div class="cx-fields"><label>Trades page or execution<textarea name="execution" rows="4" required maxlength="100000" placeholder="Copy a whole Trades page, including the exit times, or paste a single Execution."></textarea></label></div>
    <div style="scroll-margin-bottom:120px" data-summary aria-live="polite"></div>`;
  const summary=form.querySelector("[data-summary]");
  const {execution,destination}=form.elements;
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{
    summary.replaceChildren();
    if(!execution.value.trim() || !form.checkValidity())return;
    try{
      const account=destination?.value || "";
      const parsed=parseTradePaste(execution.value,account);
      const fresh=newExecutions(parsed.trades,app.trades);
      const canSave=account && fresh.length && !app.demo;
      const label=parsed.page?"Save "+fresh.length+" new "+(fresh.length===1?"trade":"trades"):"Save trade";
      summary.innerHTML=preview(parsed,fresh)+(canSave?
        '<button type="button" class="cx-btn primary">'+label+'</button>':
        !fresh.length?"Possible duplicate. Check Trades before importing.":app.demo?"Preview only in demo mode.":"Add an account to save.");
      summary.scrollIntoView({block:"nearest"});
      if(!canSave)return;
      summary.querySelector("button").onclick=async()=>{
        const disable=value=>form.querySelectorAll("button,textarea,select").forEach(el=>el.disabled=value);
        const valid=()=>active() && form.isConnected && app.accounts.some(a=>a.label===account);
        disable(true);
        const save=async()=>{
          if(!valid())throw Error();
          const saved=await store.loadTrades();
          if(!valid() || store.stale)throw Error();
          const rows=newExecutions(parsed.trades,saved).filter(t=>fresh.includes(t));
          if(!rows.length)return "Already in your journal.";
          await ensureHeaders();
          const result=await writeHistory(store,rows.map(t=>tradeToRow(details(t))),valid,()=>{});
          if(result.saved!==result.total)throw Error();
          await refreshTrades();
          execution.value="";
          return (parsed.page?result.saved+(result.saved===1?" trade saved.":" trades saved."):"Trade saved.")+(result.queued?" Waiting to sync.":"");
        };
        try{
          const result=navigator.locks?await navigator.locks.request("floe-import",save):await save();
          summary.innerHTML=result+' <a class="cx-btn" href="#trades">View trades</a>';
          toast(result);
          if(!parsed.page)onSaved?.();

        }catch{summary.textContent="Could not confirm the save. Check Trades before retrying."}
        finally{disable(false); if(parsed.page && !execution.value)execution.focus()}
      };
    }catch(error){summary.textContent=error.message}
  };
}

export function openExecution(parent,account){
  const store=getStore(), key=journalKey();
  const form=document.createElement("form");
  form.className="connections";
  form.dataset.execution="";
  const dialog=openSheet({title:"Paste TradeSystem",body:form,cancelLabel:"Close"});
  setupExecution(form,store,()=>getStore()===store && journalKey()===key,()=>{
    dialog.close();
    parent.close();
  });
  if(account && app.accounts.some(a=>a.label===account))form.elements.destination.value=account;
  form.elements.execution.focus();
}
