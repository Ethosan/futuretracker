import {captureNotice} from "../capture-health.js";
import {esc,usd,icon} from "../ui.js";
import {accountName,rulesFor} from "../model.js";
import {tradingToday} from "../market.js";
import {rankedAccounts,allPayoutCycles,consistencyRoom,missingData} from "../briefing.js";
import "./briefing.css";

export const captureBanner=()=>`<a class="gb-notice" role="status" href="#connections" data-capture-notice ${captureNotice()?"":"hidden"}>${esc(captureNotice())}</a>`;
const dollars=n=>n==null || !Number.isFinite(n)?"—":usd(n,{sign:false,cents:!Number.isInteger(n)});
const percent=n=>n==null?"—":Number(n.toFixed(2))+"%";
const metric=(key,value)=>`<div><small>${key}</small><b>${value}</b></div>`;
const label=a=>esc(a.nickname || a.label || accountName(a));
const title=row=>`<div class="gb-name"><strong>${label(row.a)}</strong><small class="${row.urgent?"warn":""}">${esc(row.line)}</small></div>`;
const href=a=>"#account/"+esc(a.id);
function threshold(limit){
  if(!limit)return "";
  return `<p class="gb-threshold">${limit.raised?"Today’s profit raised the target. ":""}${limit.ceiling>0?"Today’s net can reach <b>"+dollars(limit.ceiling)+"</b> before the profit target rises"+(limit.left>0?" ("+dollars(limit.left)+" more)":"")+".":"The first profitable day sets your consistency target."} This is not a daily profit cap.</p>`;
}

export function dailyBrief(metrics,today,masked){
  if(masked)return "";
  const rows=rankedAccounts(metrics,today);
  if(!rows.length)return "";
  const row=rows[0], {a,m,limit}=row, g=m.guard;
  return `<section class="panel gb" data-brief>
    <header><h2>Daily briefing</h2><a href="#accounts">Accounts · ${rows.length}</a></header>
    <a class="gb-focus" href="${href(a)}">${title(row)}${icon("chev","width=18 height=18")}</a>
    <div class="gb-numbers">
      ${metric("Balance",dollars(m.balance))}${metric("Active floor",dollars(m.floor))}
      ${metric("Drawdown room",dollars(m.room))}${metric("Daily loss room",dollars(m.dllRoom))}
      ${m.consistencyLimit?metric("Best day",dollars(m.bestDay))+metric("Consistency",percent(m.consistency)+" / "+m.consistencyLimit+"%"):""}
      ${m.phase==="eval" && m.target?metric("Profit target",dollars(m.target))+metric("Still needed",dollars(row.remaining)):""}
      ${g && !g.exhausted && g.target?metric("Profit target",dollars(g.target))+metric("Still needed",dollars(g.remaining)):""}
    </div>
    ${!m.missingPnl && !g?.pending?threshold(limit):""}
    <small>Journal closes · ${esc(today)}${m.lastTrade?" · Last entry "+esc(m.lastTrade):""}</small>
  </section>`;
}

let order="attention";
export function mountBoard(host,metrics,masked){
  host.replaceChildren();
  if(masked)return;
  const today=tradingToday();
  if(!rankedAccounts(metrics,today).length)return;
  host.innerHTML=`<section class="panel gb" data-board><header><h2>Account watch</h2><small>Journal closes</small></header>
    <div class="gb-sort" role="group" aria-label="Rank accounts by">${[["attention","Attention"],["risk","Least room"],["payout","To target"]].map(([k,l])=>`<button type="button" data-rank="${k}">${l}</button>`).join("")}</div>
    <div data-ranked></div></section>`;
  let expanded=false;
  function draw(){
    const rows=rankedAccounts(metrics,today,order);
    for(const b of host.querySelectorAll("[data-rank]"))b.setAttribute("aria-pressed",String(order===b.dataset.rank));
    host.querySelector("[data-ranked]").innerHTML=rows.slice(0,expanded?rows.length:4).map(row=>{
      const {m,a}=row;
      return `<a class="gb-row" href="${href(a)}">${title(row)}
        ${metric("DD room",dollars(m.room))}${metric("Daily room",dollars(m.dllRoom))}
        ${metric("To target",dollars(row.remaining))}</a>`;
    }).join("")+(rows.length>4?`<button class="link" data-expand aria-expanded="${expanded}">${expanded?"Show fewer":"Show all "+rows.length}</button>`:"");
  }
  host.onclick=e=>{
    const sort=e.target.closest("[data-rank]");
    if(sort){order=sort.dataset.rank;draw()}
    if(e.target.closest("[data-expand]")){expanded=!expanded;draw();host.querySelector("[data-expand]").focus({preventScroll:true})}
  };
  draw();
}

export function cycleJournal(a,m,txns,masked,trades){
  if(masked || ["personal","paper"].includes(a.firm))return "";
  const pending=txns.filter(t=>t.type==="Payout" && t.pending && (!m.from || t.date>=m.from));
  const rows=allPayoutCycles(a,m,txns,trades,rulesFor(a,"funded"));
  if(!rows.length && !pending.length && !m.guard)return "";
  const gap=missingData(m);
  return `<section class="panel gb" data-cycles>
    <header><h2>Payout history</h2><button type="button" class="link" data-add-txn="Payout">Add payout</button></header>
    ${gap?`<p class="warn">${esc(gap)}. Check your statement before relying on these estimates.</p>`:""}
    ${pending.map(t=>`<button type="button" class="gb-focus" data-txn="${esc(t.id)}"><strong>Pending · ${dollars(Number(t.amount))}</strong><span>Review request</span></button><button type="button" class="link" data-approval="${esc(t.id)}">Record approval</button>`).join("")}
    ${!pending.length && !m.missingPnl && a.status==="funded"?threshold(consistencyRoom(m,tradingToday())):""}
    ${rows.length?`<small>Gross withdrawals · Latest first</small>`:"<small>Approved payouts will close each cycle automatically when recorded. Pending requests keep it open.</small>"}
    ${rows.map(c=>`<article>
      <header><strong>${c.archived?"Past phase · ":""}Cycle ${c.number} · ${esc(c.date)}</strong><b>${dollars(c.amount)} paid</b></header>
      <div class="gb-numbers">
        ${metric("Cycle profit",dollars(c.profit))}${metric("Best day"+(c.bestDate?" · "+esc(c.bestDate):""),c.bestDate?dollars(c.best):"—")}
        ${metric(c.phaseBest!=null?"Phase consistency":"Consistency",percent(c.consistency))}${metric("Balance after",dollars(c.balance))}
      </div>
      ${c.phaseBest!=null?`<small>Phase best ${dollars(c.phaseBest)} · ${esc(c.phaseDate)}</small>`:""}
      ${c.archived?"<small>Reconstructed with saved funded rules. Verify the opening balance and dates.</small>":""}
      ${c.ambiguous?"<small>Includes all entries on the approval date. Confirm the cutoff with your firm.</small>":""}
      ${c.payments.map(t=>`${t.requestedAt?"<small>Requested "+esc(t.requestedAt)+"</small>":""}<button type="button" class="link" data-txn="${esc(t.id)}">Review ${dollars(Number(t.amount))} payout</button>`).join("")}
    </article>`).join("")}
  </section>`;
}
