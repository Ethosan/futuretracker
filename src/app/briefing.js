import { equityHistory, ratio, scenario } from "./guard.js";

const cents=n=>Math.round(n*100)/100;

// Largest session net that leaves the current target unchanged, to the cent.
// Compare against the target before today's fills to detect a moving goal.
export function consistencyRoom(m,today){
  const g=m.guard,r=m.rules;
  if(!g || !m.consistencyLimit || g.exhausted || g.ambiguous || g.last>=today)return null;
  const phase=r.consistencyWindow==="phase";
  const prior=phase?cents(m.pnl-m.cyclePnl):0;
  const limit=target=>{
    const raw=Math.max(0,target+prior)*m.consistencyLimit;
    return Math.max(0,(r.strictConsistency?Math.ceil(raw-1e-7)-1:Math.floor(raw+1e-7))/100);
  };
  let best=0;
  for(const [date,pnl] of m.daily)if(date<today && (phase || !g.last || date>g.last))best=Math.max(best,cents(pnl));
  const previous=scenario({...m,bestDay:best,balance:cents(m.balance-m.todayPnl),
    pnl:cents(m.pnl-m.todayPnl),cyclePnl:cents(m.cyclePnl-m.todayPnl)});
  const before=limit(previous.target), ceiling=limit(g.target);
  return {ceiling,left:cents(ceiling-m.todayPnl),raised:g.target>previous.target && m.todayPnl>before,
    near:before>0 && m.todayPnl>=0.9*before && m.todayPnl<=before};
}

export function missingData(m){
  if(m.missingPnl)return "Missing net P&L";
  if(m.guard?.ambiguous)return "Check the payout-day cutoff";
  if(m.guard?.duration?.unknown)return "Check hold times and fills";
  if(m.guard?.verifySchedule)return "Check payout schedule";
  return "";
}

export function rankedAccounts(metrics,today,sort="attention"){
  const rows=metrics.filter(({a})=>["funded","eval","live"].includes(a.status) && !["personal","paper"].includes(a.firm))
    .map(({a,m})=>{
      const g=m.guard,limit=consistencyRoom(m,today),gap=missingData(m);
      const risk=Math.min(m.roomPct??Infinity,m.dll?m.dllRoom/m.dll:Infinity);
      const urgent=!!(m.floorHit || m.dailyHit || risk<=0.25);
      let line,priority=5,remaining=Infinity;
      if(urgent){
        priority=0;
        if(m.floorHit)line="Drawdown floor touched";
        else if(m.dailyHit)line="Daily loss limit hit";
        else line=m.dll && m.dllRoom/m.dll<=(m.roomPct??Infinity)?"Low daily room":"Low drawdown room";
      }else if(gap || g?.capHit){
        priority=1;
        line=gap || "Daily profit cap exceeded";
      }else if(g?.pending || g?.exhausted){
        priority=4;
        line=g.pending?"Payout pending":"Payout limit reached";
      }else if(limit?.raised || limit?.near || (g && !m.consistencyOk)){
        priority=2;
        line=limit?.raised?"Consistency target increased":limit?.near?"Near target increase":"Above consistency limit";
      }else if(g?.ready){
        priority=3;
        line="Journal checks met";
      }else if(!m.tradingDays)line="No trades recorded";
      else if(g)line=g.remaining?"Building cycle profit":g.state;
      else line=m.phase==="eval"?"Evaluation":"Live account";
      if(!m.missingPnl){
        if(m.phase==="eval" && m.target)remaining=Math.max(0,m.target-m.pnl);
        if(g && !g.exhausted && !g.pending && g.target>0)remaining=g.remaining;
      }
      return {a,m,limit,urgent,line,priority,risk,remaining};
    });
  return rows.sort((x,y)=>(sort==="payout"?x.remaining-y.remaining:sort==="risk"?(x.m.room??Infinity)-(y.m.room??Infinity):0)
    || x.priority-y.priority || x.risk-y.risk || x.remaining-y.remaining || x.a.label.localeCompare(y.a.label));
}

// One pass over journal sessions. Same-day debits share a cutoff because
// transactions only record a date. Keep pending requests outside closed cycles.
export function payoutHistory(m,txns){
  const payments=txns.filter(t=>t.type==="Payout" && !t.pending && (!m.from || t.date>=m.from));
  const groups=new Map();
  for(const p of payments){
    if(!groups.has(p.date))groups.set(p.date,[]);
    groups.get(p.date).push(p);
  }
  const rows=[];
  let first="",profit=0,best=0,bestDate="",phaseProfit=0,phaseBest=0,phaseDate="",count=0;
  for(const d of m.history){
    if(!first)first=d.date;
    profit=cents(profit+d.pnl);
    phaseProfit=cents(phaseProfit+d.pnl);
    if(d.pnl>best){best=d.pnl;bestDate=d.date}
    if(d.pnl>phaseBest){phaseBest=d.pnl;phaseDate=d.date}
    const paid=groups.get(d.date);
    if(!paid)continue;
    const phase=m.rules.consistencyWindow==="phase";
    rows.push({first,date:d.date,profit,best,bestDate,consistency:ratio(phase?phaseBest:best,phase?phaseProfit:profit),
      phaseBest:phase?phaseBest:null,phaseDate:phase?phaseDate:"",amount:d.debit,balance:d.balance,
      payments:paid,number:++count,ambiguous:d.hasTrades || paid.length>1});
    first="";profit=0;best=0;bestDate="";
  }
  return rows.reverse();
}

// Preserve older funded segments without carrying their best days into the active phase.
export function allPayoutCycles(a,m,txns,trades,fundedRules){
  const rows=payoutHistory(m,txns);
  if(!m.from || !txns.some(t=>t.date<m.from && t.type==="Payout" && !t.pending))return rows;
  const start=a.fundedAt || "";
  const cuts=[...new Set([start,...(a.resets||[]).filter(d=>d>start && d<m.from),m.from])].sort();
  for(let i=cuts.length-2;i>=0;i--){
    const from=cuts[i],end=cuts[i+1];
    const within=t=>t.date>=from && t.date<end;
    const payouts=txns.filter(t=>t.type==="Payout" && within(t));
    if(!payouts.some(t=>!t.pending))continue;
    const fills=trades.filter(t=>t.account===a.label && within(t));
    const {history}=equityHistory(fundedRules,Number(fundedRules.start??a.size),fills,payouts,end,from);
    const archived=payoutHistory({history,from,rules:fundedRules},payouts);
    rows.push(...archived.map(row=>({...row,archived:true})));
  }
  return rows;
}
