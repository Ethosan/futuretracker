import {esc,usd} from "../ui.js";
import {scenario} from "../guard.js";
import {paceNotes,pacePolicy} from "../pace.js";
import {firmGuide} from "../firm-guide.js";
import {payoutFigures,splitShare} from "../model.js";
import {tradingToday} from "../market.js";
import "./guard.css";

const money=n=>n==null?"—":usd(n,{sign:false,cents:!Number.isInteger(Number(n))});
const pct=n=>n==null?"Unverified":Number(n.toFixed(2))+"%";
const stat=(label,value)=>`<div><span>${label}</span><b>${value}</b></div>`;
const check=(label,value,ok)=>`<li><span>${label}</span><strong data-result="${ok==null?"unknown":ok?"met":"hold"}">${ok==null?"?":ok?"✓":"!"} ${value}</strong></li>`;

function checklist(m){
  const r=m.rules, g=m.guard, d=g.duration;
  const seconds="Over "+Number(r.holdSeconds)+" seconds";
  return `<h3>Payout checks</h3><ul>
    ${r.minBalance?check("Minimum balance",money(r.minBalance)+(m.balance<r.minBalance?" · "+money(r.minBalance-m.balance)+" short":""),m.balance>=r.minBalance):""}
    ${m.consistencyLimit?check("Best day · "+m.consistencyLimit+(r.strictConsistency?"% (strict)":"% limit"),pct(m.consistency),m.consistency==null?null:m.consistencyOk):""}
    ${r.minDays?check("Winning days"+(r.winningDayMin?" ≥ "+money(r.winningDayMin):""),m.winDays+" / "+m.minDays,m.winDays>=m.minDays):""}
    ${d?check(seconds+" · trades",pct(d.tradePct),d.tradesOk)+check(seconds+" · profit",pct(d.profitPct),d.profitOk):""}
    ${r.dailyProfitCap?check("Daily profit cap",money(r.dailyProfitCap),!g.capHit):""}
    ${r.lifetimeCap?check("Lifetime cap",money(m.paidOut)+" / "+money(r.lifetimeCap),!g.exhausted):""}
    ${r.maxPayouts?check("Payouts left",Math.max(0,Number(r.maxPayouts)-m.payouts)+" / "+Number(r.maxPayouts),!g.exhausted):""}
    ${g.pending?check("Open request","Pending",false):""}
    ${r.intervalDays?check("Request interval · "+Number(r.intervalDays)+" days",g.nextDate?"Est. "+esc(g.nextDate):"Confirm date",g.nextDate?g.nextDate<=tradingToday():null):""}
    ${r.minPayout?check("Minimum request",money(r.minPayout),r.reviewPayout?null:payoutFigures(r,m.cyclePnl).gross>=r.minPayout):""}
    ${check("Firm approval and live equity","Verify with firm",null)}
  </ul>
  ${d?`<p>Both shares must exceed ${Number(r.holdShare)}%. Estimated from closed trades and positive P&amp;L this cycle. ${d.unknown?d.unknown+" trades need exact timestamps or individual fills.":""}</p>`:""}
  ${g.ambiguous?"<p>Trades on the payout date count toward the previous cycle. Check the cutoff against your statement.</p>":""}
  ${r.gauntlet?"<p>Hold the minimum balance through approval. Confirm your request window, agreement and Rise verification with Tradeify. The fifth approval closes this account.</p>":""}
  ${r.reviewPayout?"<p>Additional firm conditions apply. Verify the payout tier and any required buffer on the firm dashboard.</p>":""}`;
}

function risk(m){
  const r=m.rules;
  const type=({static:"Static",intraday:"Intraday trailing",eod:"End-of-day trailing"})[r.ddType]||"Trailing";
  return `<h3>${type} drawdown</h3>
    <div class="fg-stats">${stat("Active floor",money(m.floor))}${stat("Room now",money(m.room))}
    ${stat(r.ddType==="eod"?"Projected EOD floor":"Current peak",money(r.ddType==="eod"?m.projected:m.peak))}
    ${stat("Room at close",money(m.balance-m.projected))}</div>
    ${r.lockFloor!=null && r.ddType!=="static"?`<p>${m.locked?"Locked at "+money(r.lockFloor):"Locks at "+money(Number(r.lockFloor)+Number(r.dd))+" with a fixed floor of "+money(r.lockFloor)+(r.lockOnRequest?" or on a payout request":"")}.</p>`:""}
    ${m.history.length?`<div class="fg-chart">
      <div class="fg-legend"><span>Balance</span><span>Peak</span><span>Floor</span>${m.dll?"<span>Daily limit</span>":""}</div>
      <svg viewBox="0 0 540 154" aria-label="Recorded balance, peak and risk limits by session" role="img"></svg>
      <input data-day type="range" aria-label="Inspect trading day" min="0" max="${m.history.length-1}" value="${m.history.length-1}" ${m.history.length===1?"disabled":""}>
      <div data-day-info></div></div>`:""}
    ${m.floorHit?"<p class='fg-alert'>Closed balance touched the floor on "+esc(m.floorHit)+". Check for a hard breach with the firm, even if the balance recovered.</p>":""}
    ${m.dll?`<p>${r.softDaily?"Soft daily loss limit":"Daily loss limit"} ${money(m.dll)} · ${money(m.dllRoom)} left today. ${r.raisedDll && m.dll!==r.raisedDll?"Rises to "+money(r.raisedDll)+" next session after closing at "+money(r.raiseAt)+" or higher.":""}</p>`:""}
    <p>Based on journal closes. Open losses can touch a limit between fills. Verify live net liquidation with your broker.</p>`;
}

export function guardPanel(a,m,masked){
  if(["personal","paper"].includes(a.firm)||a.status==="pending") return "";
  if(masked)return '<div class="card fg">Show P&amp;L to review Floe Guard.</div>';
  const r=m.rules,g=m.guard;
  const guide=firmGuide(a,m.phase);
  const state=a.status==="breached"?"Hard breach recorded":a.status==="closed"?"Closed":g?.state ||
    (m.floorHit?"Check drawdown":m.dailyHit?"Daily limit hit":"Session review");
  const header=g?g.exhausted?"No payouts left":g.pending?"Request under review":g.remaining?money(g.remaining)+" to target":g.ready?"Journal checks met":"Review payout checks":m.target?money(Math.max(0,m.target-m.pnl))+" to profit target":"Risk history";
  return `<section class="card fg" data-guard aria-label="Floe Guard">
    <header><strong>Floe Guard</strong><span>${state}</span></header>
    <h2>${header}</h2>
    ${guide?.note?`<p class="fg-focus">${esc(guide.note)}</p>`:""}
    ${m.dailyBreach?`<p class="fg-alert">Recorded losses reached the account-ending limit on ${esc(m.dailyBreach)}. Verify your account status.</p>`:""}
    ${g?`<div class="fg-stats">${stat("Cycle profit",money(m.cyclePnl))}${stat("Best day"+(g.bestDate?" · "+esc(g.bestDate):""),g.bestDate?money(m.bestDay):"—")}
      ${stat("Profit target",g.target?money(g.target):"—")}${stat("Balance target",g.target?money(g.requiredBalance):"—")}</div>
      ${g.target>0?`<progress aria-label="Cycle profit progress" value="${Math.min(g.target,Math.max(0,m.cyclePnl))}" max="${g.target}"></progress>`:""}
      <details class="fg-explain"><summary>How this target is calculated</summary>
      ${m.consistencyLimit && m.bestDay>0?`<p>${r.strictConsistency?"Strict limit · ":""}${money(m.bestDay)} ÷ ${m.consistencyLimit}% requires ${money(g.consistencyTarget)} in ${r.consistencyWindow==="phase"?"funded phase":"cycle"} profit. ${r.gauntlet && !m.consistencyOk?"Exceeding the consistency limit delays a payout without failing the account.":""}</p>`:""}
      ${m.consistencyLimit?`<p>${r.consistencyWindow==="phase"?"Best day and net profit carry across payouts until the funded phase resets.":"Best day resets after payout approval. Pending requests keep this cycle open."} ${r.progressive?"Payout "+(m.payouts+1)+" · 20% / 25% / 30% from the third payout onward.":""}${r.verifySchedule?"Confirm your purchase time and choose the applicable schedule in Edit rules.":""}</p>`:""}
      <p>${g.last?"Cycle after "+esc(g.last):"First recorded cycle"} · Daily profit cap ${r.dailyProfitCap?money(r.dailyProfitCap):r.gauntlet?"none listed":"unconfirmed"}</p>
      ${r.payoutCap?`<p>Per request up to <b>${money(r.payoutCap)}</b>${r.split?" · Your share at the cap "+money(Math.round(Number(r.payoutCap)*splitShare(r.split)*100)/100)+" ("+esc(r.split)+")":""}.</p>`:""}
      </details>
      <button class="btn small" type="button" data-sim-toggle aria-expanded="false">Simulate a payout</button>
      <div data-sim hidden>
        <div class="fg-fields"><label>Next day net P&amp;L<input data-change type="number" step="0.01" placeholder="0"></label>
        <label>Gross withdrawal<input data-withdraw type="number" min="0" step="0.01" placeholder="0"></label></div>
        <div data-projection aria-live="polite"></div>
        <button class="link" type="button" data-reset-sim>Reset scenario</button>
        <p>One additional trading day. This preview leaves your journal unchanged.</p>
      </div>`:""}
    ${a.firm==="pace"?pacePanel(a,m):""}
    <div class="fg-grid"><div>${m.floor!=null?risk(m):"<p>No drawdown configured. Edit the account to add your limits.</p>"}</div>
    ${g?"<div>"+checklist(m)+"</div>":""}</div>
    <footer>${esc([a.planName,a.rules?.version?"Rule snapshot "+a.rules.version:"Saved rules",a.purchasedAt?"Bought "+a.purchasedAt:"",m.from?"Phase from "+m.from:""].filter(Boolean).join(" · "))} <button class="link" type="button" data-edit>Edit rules</button></footer>
  </section>`;
}

function pacePanel(a,m) {
  const r=m.rules;
  const quote=payoutFigures(r,m.cyclePnl);
  const figures=r.paceCaps || r.buffer;
  const notes=paceNotes(a,m);
  const discipline=a.plan==="pace-discipline";
  return `${m.earnedContracts?`<p>Estimated size now · <b>${esc(m.earnedContracts)}</b></p>`:""}
    ${discipline?`<p>${esc(notes[0])}</p>`:""}
    <details class="fg-explain"><summary>${figures?"Payout estimate and limits":discipline?"Qualification details":"Size and loss limits"}</summary>
    ${figures ? `<h3>Cycle ${m.payouts+1} · estimate before eligibility checks</h3>
    <div class="fg-stats">${stat("Gross limit",money(quote.gross))}${stat("Your share",money(quote.net))}
    ${stat("Lifetime gross left",money(r.lifetimeLeft))}${stat("Minimum request",money(r.minPayout))}</div>` : ""}
    ${notes.slice(discipline?1:0).map(line=>"<p>"+esc(line)+"</p>").join("")}</details>
    ${discipline?"":`<details class="fg-explain"><summary>Trading hours, fees and prohibited practices</summary>
      ${Object.values(pacePolicy).map(line=>"<p>"+esc(line)+"</p>").join("")}</details>`}`;
}

export function bindGuard(root,m){
  const box=root.querySelector("[data-guard]");
  if(!box)return;
  const get=name=>box.querySelector("[data-"+name+"]");
  const slider=get("day");
  if(slider){
    const svg=box.querySelector("svg");
    const history=m.history;
    const lines=[["balance","var(--accent)"],["peak","var(--teal)"],["floor","var(--neg)"]];
    if(m.dll)lines.push(["limit","var(--warn)"]);
    const value=(d,key)=>key==="limit"?d.open-d.dll:d[key];
    let lo=Infinity,hi=-Infinity;
    for(const d of history)for(const [key] of lines){
      const n=value(d,key);
      lo=Math.min(lo,n);hi=Math.max(hi,n);
    }
    const lock=m.rules.ddType!=="static" ? m.rules.lockFloor : null;
    if(lock!=null)hi=Math.max(hi,Number(lock));
    const x=i=>history.length===1?270:12+516*i/(history.length-1);
    const y=n=>140-126*(n-lo)/(hi-lo||1);
    const guide=(n,color)=>`<path d="M12 ${y(n)}h516" stroke="${color}" stroke-dasharray="2 5" opacity=".7"/>`;
    svg.innerHTML=(lock!=null && !m.locked?guide(lock,"currentColor"):"")+(m.projected!==m.floor?guide(m.projected,"var(--neg)"):"")+lines.map(([key,color],i)=>{
      const points=history.map((d,n)=>x(n)+","+y(value(d,key))).join(" ");
      return `<polyline points="${points}" stroke="${color}" fill="none" stroke-width="${i?2:4}" ${i?'stroke-dasharray="7 4"':""}/>`;
    }).join("")+'<g></g>';
    slider.oninput=()=>{
      const i=Number(slider.value),d=history[i];
      svg.querySelector("g").innerHTML=`<path d="M${x(i)} 0v154" stroke="currentColor" opacity=".3"/>`+lines.map(([key,color])=>`<circle cx="${x(i)}" cy="${y(value(d,key))}" r="5" fill="${color}"/>`).join("");
      get("day-info").textContent=[d.date,"Balance "+money(d.balance),"Peak "+money(d.peak),"Floor "+money(d.floor),
        d.projected!==d.floor?"Projected floor "+money(d.projected):"",d.dll?"Daily floor "+money(d.open-d.dll):"",d.hit?"Daily loss limit touched":"",d.debit?"Paid out "+money(d.debit):""].filter(Boolean).join(" · ");
      slider.setAttribute("aria-valuetext",get("day-info").textContent);
    };
    slider.oninput();
  }
  if(!get("sim"))return;
  const change=get("change"),withdraw=get("withdraw"),r=m.rules;
  const update=()=>{
    const p=get("projection");
    if(!change.validity.valid || !withdraw.validity.valid || [change,withdraw].some(el=>Math.abs(Number(el.value))>1e9)){
      p.textContent="Use dollar amounts with up to two decimals and a nonnegative withdrawal.";return;
    }
    const amount=Number(withdraw.value),s=scenario(m,Number(change.value),amount);
    const warnings=[];
    if(m.dll && Number(change.value)<=-Number(r.raisedDll && m.balance>=r.raiseAt?r.raisedDll:m.dll))warnings.push(r.softDaily?"Soft daily loss limit reached.":"Daily loss limit reached.");
    if(amount && r.reserve && s.afterBalance<r.reserve)warnings.push("Keep at least "+money(r.reserve)+" after withdrawal.");
    if(amount && r.balancePct && amount>s.balance*r.balancePct/100)warnings.push("Above "+r.balancePct+"% of the projected balance.");
    if(amount>s.cycle && amount>0 && !r.balancePct && !r.reserve)warnings.push("Withdrawal exceeds cycle profit.");
    if(s.overCap)warnings.push("Daily profit cap exceeded.");
    if(amount && r.lifetimeCap && amount+m.paidOut>r.lifetimeCap)warnings.push("Above the remaining lifetime cap.");
    if(amount && amount<Number(r.minPayout))warnings.push("Below the minimum request.");
    if(amount && r.payoutCap && amount>Number(r.payoutCap))warnings.push("Above the request cap.");
    if(amount && (s.remaining || m.guard.pending || m.guard.exhausted || m.guard.incomplete || m.floorHit || m.dailyHit || m.winDays<m.minDays || m.guard.duration?.tradesOk===false || m.guard.duration?.profitOk===false || m.guard.nextDate>tradingToday()))warnings.push("Check outstanding payout requirements with the firm.");
    if(amount && (r.payoutPct || r.buffer) && amount>payoutFigures(r,s.cycle).gross)warnings.push(r.buffer?"Above the profit available over the buffer.":"Above the allowed profit share.");
    if(amount && r.microOnly && s.afterRoom<=0)warnings.push("A payout down to the floor closes this Labs account.");
    if(s.afterRoom!=null && s.afterRoom<=0)warnings.push("At or below the projected floor.");
    p.innerHTML='<div class="fg-stats">'+stat("New best day",money(s.best))+stat("Consistency",pct(s.share))+
      stat("Target balance",s.target?money(s.requiredBalance):"—")+stat("Still needed",money(s.remaining))+
      stat("After withdrawal",money(s.afterBalance))+stat("Room after payout",money(s.afterRoom))+
      (/^\d+\/\d+$/.test(r.split)?stat("Your share",money(Math.round(amount*splitShare(r.split)*100)/100)):"")+'</div>'+
      (warnings.length?'<p class="fg-alert">'+warnings.join(" ")+'</p>':"");
  };
  get("sim-toggle").onclick=e=>{
    const sim=get("sim");
    sim.hidden=!sim.hidden;
    e.currentTarget.setAttribute("aria-expanded",String(!sim.hidden));
    if(!sim.hidden){update();change.focus()}
  };
  change.oninput=withdraw.oninput=update;
  get("reset-sim").onclick=()=>{change.value=withdraw.value="";update()};
}
