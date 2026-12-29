import { parseTradePaste, sameExecution } from "./execution.js";

function missing(t) {
  const gaps=[];
  if(!t.entryTime)gaps.push("entry time");
  if(!t.exitTime)gaps.push("exit time");
  if(!t.entry || !t.exit)gaps.push("prices");
  if(!/Favorable excursion · MFE [\d.]+ pts/.test(t.notes))gaps.push("MFE");
  if(!/Adverse excursion · MAE [\d.]+ pts/.test(t.notes))gaps.push("MAE");
  return gaps;
}

// Only supplement a unique close. Never replace a recorded price, tag or user note.
function supplement(old,t) {
  const next={...old};
  for(const key of ["entry","exit","contract","stop","target","grossPnl","entryTime","entryAt","exitTime","exitAt"])
    if(!next[key] && t[key])next[key]=t[key];
  if(!old.entry && !old.exit && t.exitAt && old.exitTime===t.exitTime)next.exitAt=t.exitAt;
  const notes=(old.notes||"").split("\n").filter(s=>!/^TradeSystem · Exit .* · Reported P&L\. Fill prices unavailable\.$/.test(s));
  for(const line of t.notes.split("\n"))if(!notes.includes(line))notes.push(line);
  next.notes=notes.filter(Boolean).join("\n");
  return next;
}

export function guidePlan(text,account,saved,observed=Date.now()) {
  const {trades,page,source,range}=parseTradePaste(text,account,observed);
  const create=[],update=[],used=new Set();
  const rows=trades.map(t=>{
    const candidates=saved.filter(a=>a.account===account && !a.backtest && sameExecution(a,t));
    const exact=candidates.find(a=>a.id===t.id);
    const old=exact || candidates[0];
    const conflict=old && ((!exact && candidates.length>1) || used.has(old.id) ||
      +old.netPnl!==+t.netPnl || old.dir!==t.dir || +old.contracts!==+t.contracts ||
      ["entry","exit"].some(k=>old[k] && t[k] && +old[k]!==+t[k]) ||
      (old.contract && t.contract && old.contract!==t.contract) ||
      (old.entryAt && t.entryAt && Date.parse(old.entryAt)!==Date.parse(t.entryAt)));
    let state="Saved";
    if(conflict)state="Check match";
    else if(!old){
      if(!page && !t.exitAt)state="Copy replay times";
      else {create.push(t);state="New"}
    }else{
      used.add(old.id);
      if(!page){
        const next=supplement(old,t);
        if(JSON.stringify(next)!==JSON.stringify(old)){update.push(next);state="Add details"}
      }
    }
    const label=page?t.notes.split(" · ")[1]:t.notes.split("\n")[1];
    return {label:label+" · "+t.instrument+" "+t.dir+" × "+t.contracts, state,
      missing:missing(old||t), pnl:t.netPnl};
  });
  return {create,update,rows,source,range,page};
}
