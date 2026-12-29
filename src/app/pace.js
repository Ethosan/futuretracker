// Pace Help Center by program and size. All payout caps and debits are gross.
const standardCaps = [[1000],[1000,1500],[1250,1750,2000],[1500,2000,2500]];
const flexCaps = [[1000],[1000,1250],[1250,1250,1500],[1500,1750]];
const instantCaps = [[1000],[1000],[1250,1250,1500],[1500,1750]];
const flexScale = [
  [[0,1],[1500,2]],
  [[0,2],[1500,3],[2000,4]],
  [[0,3],[1500,4],[2000,5],[3000,8]],
  [[0,3],[1500,4],[2000,5],[3000,8],[4500,12]]
];
const dailyScale = [
  [[0,1],[1100,2]], [[0,1],[1050,2],[2100,4]],
  [[0,1],[1550,3],[3100,6]], [[0,1],[2300,5],[4600,10]]
];
export function paceTerms(plan,size) {
  if(plan==="pace-labs-drop-001" && +size===10000) return {microOnly:true,scale:[[0,1],[200,2],[500,3],[1000,4]],shares:[0,1000,2000,5000]};
  if(plan==="pace-labs-drop-002" && +size===25000) return {microOnly:true,scale:[[0,2],[500,5],[1250,7],[2500,10]],shares:[0,2500,5000,12500]};
  const i=[25000,50000,100000,150000].indexOf(+size);
  if(i<0) return {};
  const raiseAt=[26500,53000,106000,159000][i];
  if(plan==="pace-standard") return {paceCaps:standardCaps[i].slice(),minBalance:[26500,53000,104500,156500][i],raiseAt,raisedDll:[1000,2000,3500,5000][i],softDaily:true};
  if(plan==="pace-instant") return {paceCaps:instantCaps[i].slice(),hardDaily:true,...(i ? {raiseAt,raisedDll:[0,2000,4000,5250][i]} : {})};
  if(plan==="pace-flex-daily") return {buffer:[26100,52100,103100,154600][i],scale:structuredClone(dailyScale[i]),softDaily:true};
  if(["pace-flex-c40","pace-flex-c50"].includes(plan)) return {paceCaps:flexCaps[i].slice(),scale:structuredClone(flexScale[i])};
  return {};
}

export function applyPace(m) {
  const r=m.rules;
  if (r.hardDaily) m.dailyBreach=m.history.find(day=>day.hit)?.date;
  if (m.phase!=="funded") return;
  if (r.buffer) r.balanceOffset=m.balance-m.cyclePnl-r.buffer;
  if (r.paceCaps && r.payoutCap===r.paceCaps[0])
    r.payoutCap=r.paceCaps[Math.min(m.payouts,r.paceCaps.length-1)];
  if (r.lifetimeCap) r.lifetimeLeft=Math.max(0,Math.round((r.lifetimeCap-m.paidOut)*100)/100);
  if (r.scale) {
    // FLEX earns size on finalized closes. Labs uses current realized profit.
    const profit=Math.max(0,r.microOnly ? m.pnl : m.peak-m.start);
    const count=r.scale.filter(([threshold])=>profit>=threshold).at(-1)?.[1];
    if (count) m.earnedContracts=r.microOnly ? count+" micro"+(count===1?"":"s") :
      count+" mini"+(count===1?"":"s")+" / "+count*10+" micros";
  }
}

export const pacePolicy = {
  hours:"Be flat and cancel pending orders by 4:10 PM ET or the earlier instrument close. Trading resumes at 6 PM ET where supported, Sunday after Friday’s cutoff. No overnight or weekend holds.",
  news:"Scheduled news is allowed. Normal limits, instrument hours and slippage still apply.",
  hedge:"No opposing exposure across accounts or traders, including NQ/MNQ and ES/MES. Own-account copying under the same KYC is allowed. Group trading and copying other traders are prohibited.",
  review:"From Dec 15, 2026, shared networks across KYC identities, over 50% matching another trader’s fills, shared accounts or payout details, identity masking and platform exploits can disqualify payouts. Floe cannot verify those checks.",
  costs:"Prop round trips cost $4.50 per mini or $1.50 per micro. Imported net results already include reported costs. Up to four active funded Prop accounts."
};

export function paceNotes(a, m) {
  if(a.firm!=="pace") return [];
  const r=m.rules;
  if(a.plan==="pace-discipline") return [
    "14 qualified trading days and a Discipline Score of at least 95. Check the official score and locked risk profile. Ordinary logged days do not establish qualification.",
    m.phase==="eval" ? "No profit target or daily loss limit. The floor stops at $50,000." :
      "Each cycle needs 14 new qualified days, 95+ and positive eligible profit. The share is 50%, capped at $1,000 per cycle and $3,000 lifetime."
  ];
  const notes=[];
  if(m.earnedContracts) notes.push("Estimated size now · "+m.earnedContracts+(r.microOnly ? " based on realized profit. No minis." : " based on finalized closes. Earned increases apply next session and stay earned."));
  if(r.shares) notes.push("Total profit tiers · "+r.shares.map((v,i)=>"$"+v.toLocaleString("en-US")+" → "+[35,50,75,100][i]+"%").join(" · ")+". Verify the applied share. A payout down to the floor closes the account.");
  if(r.buffer) notes.push("Only profit above $"+r.buffer.toLocaleString("en-US")+" is available. No 50% reduction.");
  if(r.paceCaps) notes.push("50% of eligible profit, limited by this cycle’s cap and the lifetime amount left. Your share is 90% of that gross amount.");
  if(m.dll) notes.push("Daily loss includes open losses and closed results, 6 PM to 6 PM ET. "+(r.hardDaily?"Reaching it ends the account.":r.softDaily?"Reaching it locks trading until 6 PM ET.":"Confirm enforcement with Pace."));
  if(r.raiseAt) notes.push("Daily limit permanently increases to $"+r.raisedDll.toLocaleString("en-US")+" the session after a $"+r.raiseAt.toLocaleString("en-US")+" end-of-day balance.");
  return notes;
}

// Answers about published terms stay on device, even when AI is enabled.
export function paceAnswer(a,m,question,figures) {
  const q=question.toLowerCase(), r=m.rules;
  if(!/pace rules|payout|withdraw|qualif|contract|scal(?:e|ing)|commissions?|daily loss|\bdll\b|hedg|copy trad|prohibited|\bkyc\b|cutoff|trading hours|overnight|weekend|news trad|consistency|discipline score/.test(q)) return "";
  const notes=paceNotes(a,m);
  if(a.plan==="pace-discipline") return notes.join(" ");
  if(/overnight|weekend|trading hours|cutoff/.test(q)) return pacePolicy.hours;
  if(/hedg|copy trad|prohibited|\bkyc\b/.test(q)) return pacePolicy.hedge+" "+pacePolicy.review;
  if(/news trad/.test(q)) return pacePolicy.news;
  if(/commission/.test(q)) return pacePolicy.costs;
  if(/contract|scal(?:e|ing)/.test(q)) return m.earnedContracts ? notes[0] : r.maxContracts ? "Contract limit · "+r.maxContracts : "Check the contract limit on your Pace dashboard.";
  const cash=n=>n.toLocaleString("en-US",{style:"currency",currency:"USD"});
  const details=[];
  if(m.dll) details.push("Current daily loss limit "+cash(m.dll)+".");
  if(m.dailyBreach) details.push("Recorded results reached the account-ending daily limit on "+m.dailyBreach+". Verify account status.");
  if(m.consistencyLimit) details.push("Best day limit "+m.consistencyLimit+"% of net profit including losses.");
  if(m.phase==="eval") {
    if(m.target) details.push("Evaluation target "+cash(m.target)+".");
    details.push(m.minDays ? "Minimum trading days · "+m.minDays+"." : "No minimum trading days.");
  } else if(m.guard) {
    if(m.minDays) details.push(m.winDays+" of "+m.minDays+" winning days"+(r.winningDayMin?" at "+cash(r.winningDayMin)+" or more":"")+".");
    if(!m.missingPnl && (r.paceCaps || r.buffer)) {
      const quote=figures(r,m.cyclePnl);
      details.push("Cycle "+(m.payouts+1)+" · "+m.guard.state+". Estimated "+cash(quote.gross)+" gross and "+cash(quote.net)+" after the split, subject to qualification. Minimum gross "+cash(r.minPayout)+".");
      if(m.guard.remaining) details.push(cash(m.guard.remaining)+" short of the recorded profit threshold.");
    }
  }
  return [...details,...notes,"Verify live limits and eligibility with Pace."].join(" ");
}
