import { getStore } from "../../state.js";
import { journalKey } from "../store.js";
import { openSheet } from "../ui.js";
import { accountName } from "../model.js";
import { parseExecution, sameExecution, displayPrice } from "../execution.js";
import { app, saveTrade } from "../store.js";
import { details } from "../receiver.js";
import { esc, usd, toast } from "../ui.js";

export function setupExecution(form,store,active,onSaved){
  form.innerHTML=`
    ${app.accounts.length ? `<div class="cx-fields"><label>Save to account<select required name="destination">
      ${app.accounts.length>1?'<option value="">Choose an account</option>':""}
      ${app.accounts.map(a=>'<option value="'+esc(a.label)+'">'+esc(accountName(a) === a.label ? a.label : accountName(a)+' · '+a.label)+'</option>').join("")}</select></label></div>`:'<p><a href="#accounts">Add an account</a> to save a trade.</p>'}
    <div class="cx-fields"><label>Execution details<textarea name="execution" rows="5" required maxlength="50000" placeholder="Paste one trade here. You can include Execution intelligence."></textarea></label></div>

    <div style="scroll-margin-bottom:120px" data-summary aria-live="polite"></div>`;
  const summary=form.querySelector("[data-summary]");
  form.oninput=()=>{
    summary.replaceChildren();
    if(form.elements.execution.value.trim() && form.checkValidity()) form.requestSubmit();
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const {execution,destination}=form.elements;
    try{
      const t=parseExecution(execution.value,destination?.value || "");
      const duplicate=app.trades.some(a=>sameExecution(a,t));
      const canSave=t.account && !duplicate && !app.demo;
      summary.innerHTML=`<h3>${esc(t.instrument)} · ${t.dir} × ${t.contracts} · ${app.hideMoney?"Hidden":usd(t.netPnl)}</h3>
        <p>${displayPrice(t.entry)} → ${displayPrice(t.exit)}<br>${esc(t.date)} · ${t.entryTime} → ${t.exitTime||"Exit time missing"} · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}</p>
        ${duplicate?"Possible duplicate. Check Trades before importing.":app.demo?"Preview only in demo mode.":canSave?'<button type="button" class="cx-btn primary">Save trade</button>':"Add an account to save."}`;
      summary.scrollIntoView({block:"nearest"});
      if(canSave)summary.querySelector("button").onclick=async()=>{
        const disable=value=>form.querySelectorAll("button,textarea,select").forEach(el=>el.disabled=value);
        disable(true);
        const save=async()=>{
          if(!active() || !form.isConnected || !app.accounts.some(a=>a.label===t.account))throw Error();
          const trades=await store.loadTrades();
          if(!active() || !form.isConnected)throw Error();
          if(trades.some(a=>sameExecution(a,t)))return "Already in your journal.";
          await saveTrade(details(t),true);
          form.reset();
          return "Trade saved.";
        };
        try{
          const result=navigator.locks?await navigator.locks.request("floe-import",save):await save();
          summary.innerHTML=result+' <a class="cx-btn" href="#trades">View trades</a>';
          toast(result);
          onSaved?.();
        }catch{summary.textContent="Could not confirm the save. Check Trades before retrying."}
        finally{disable(false)}
      };
    }catch(error){summary.textContent=error.message}
  };
}

export function openExecution(parent,account){
  const store=getStore(), key=journalKey();
  const form=document.createElement("form");
  form.className="connections";
  form.dataset.execution="";
  const dialog=openSheet({title:"Paste TradeSystem",body:form});
  setupExecution(form,store,()=>getStore()===store && journalKey()===key,()=>{
    dialog.close();
    parent.close();
  });
  if(account && app.accounts.some(a=>a.label===account))form.elements.destination.value=account;
  form.elements.execution.placeholder="Copy from Execution through the replay times, then paste here.";
  form.elements.execution.focus();
}
