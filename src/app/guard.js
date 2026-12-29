import { countsAsTrade } from "../trade.js";
// Guard uses the account's saved rules and closed executions. No live equity is inferred.
const gauntlet = {
  10000: [11000,600], 25000: [26500,1000], 50000: [53000,2000],
  100000: [104500,3000], 150000: [156500,5000]
};
export function guardDefaults(firm, plan, size) {
  if (firm === "tradeify" && plan === "tradeify-growth-gauntlet" && gauntlet[size]) {
    const [minBalance,raisedDll] = gauntlet[size];
    return { minBalance, raisedDll, raiseAt:Math.round(size*1.06), holdSeconds:10, holdShare:50,
      intervalDays:3, softDaily:true, lockOnRequest:true, dailyProfitCap:null, gauntlet:true };
  }
  if (plan==="fundednext-futures-rapid-pro")
    return {cycleGoal:500, intervalDays:3, laterCap:({25000:850,50000:1250,100000:2500})[size]};
  if (plan==="apex-eval") return {consistency:50,strictConsistency:true,minBalance:Number(size)+({25000:1000,50000:2000,100000:3000,150000:4000})[size]+600};
  return {};
}

const round = n => Math.round(n * 100) / 100;
const ceil = n => Math.ceil(n * 100 - 1e-7) / 100;
export const ratio = (best, profit) => profit > 0 && best > 0 ? best / profit * 100 : null;

// A payout date ends a cycle, including the trades filed on that date.
// Only the full debit changes the trading balance. Cash received can differ after the split.
export function equityHistory(r, start, trades, payments, today, from='') {
  const events = new Map();
  function day(date) {
    if (!events.has(date)) events.set(date,{date, trades:[], payments:[]});
    return events.get(date);
  }
  for (const trade of trades) day(trade.date).trades.push(trade);
  for (const pay of payments) {
    if(r.lockOnRequest && pay.requestedAt && pay.requestedAt>=from && pay.requestedAt<pay.date && !pay.pending)
      day(pay.requestedAt).payments.push({...pay,pending:true});
    day(pay.date).payments.push(pay);
  }
  const dd = Number(r.dd) || 0;
  const lock = r.lockFloor == null || r.lockFloor === "" ? null : Number(r.lockFloor);
  let balance=start, peak=start, floor=dd ? start-dd : null, lowestRoom=dd || null;
  let raised=false, locked=false, dailyHit=false, floorHit="", dll=Number(r.dll)||null;
  const history=[];
  const trail = high => {
    if (!dd || locked || r.ddType==="static") return floor;
    return Math.max(floor,Math.min(lock ?? Infinity,round(high-dd)));
  };
  const inspect = date => {
    if(!dd)return;
    const room=round(balance-floor);
    lowestRoom=Math.min(lowestRoom,room);
    if (room<=0 && !floorHit) floorHit=date;
  };
  for(const date of [...events.keys()].sort()) {
    const event=events.get(date);
    const open=balance;
    let hit=false, debit=0;
    dll=Number(raised ? r.raisedDll : r.dll)||null;
    for(const t of event.trades) {
      balance=round(balance+Number(t.netPnl||0));
      if(r.ddType==="intraday") {
        peak=Math.max(peak,balance);
        floor=trail(peak);
      }
      if(dll && round(balance-open)<=-dll) hit=true;
      inspect(date);
    }
    const pnl=round(balance-open);
    if(date===today)dailyHit=hit;
    if(date<today) {
      peak=Math.max(peak,balance);
      floor=trail(peak);
      if(r.raiseAt && r.raisedDll && balance>=Number(r.raiseAt))raised=true;
    }
    for(const p of event.payments) {
      if(dd && lock!=null && (r.lockOnRequest || (!p.pending && r.lockOnPayout))) {
        locked=true;
        floor=lock;
      }
      if(!p.pending)debit+=Number(p.amount);
    }
    balance=round(balance-debit);
    inspect(date);
    history.push({date,hasTrades:event.trades.length>0,balance,floor,peak,hit,dll,debit,pnl,open,projected:trail(Math.max(peak,balance))});
  }
  dll=Number(raised ? r.raisedDll : r.dll)||null;
  return {history,balance,peak,floor,lowestRoom,projected:trail(Math.max(peak,balance)),
    dll, dailyHit, floorHit,locked:locked || (lock!=null && floor===lock)};
}

export function durationCheck(trades, rules) {
  if(!rules.holdSeconds || !rules.holdShare)return null;
  let count=0, qualified=0, profit=0, unknown=0;
  const precise = value => /T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(value||"") ? Date.parse(value) : NaN;
  for(const t of trades) {
    const held=precise(t.exitAt)-precise(t.entryAt);
    if(!countsAsTrade(t) || !Number.isFinite(held) || held<0 || t.legs?.entry?.length>1 || t.legs?.exit?.length>1 ||
      t.netPnl==null || !Number.isFinite(Number(t.netPnl))) { unknown++; continue; }
    const wins=Math.max(0,Number(t.netPnl));
    profit+=wins;
    if(held>rules.holdSeconds*1000){count++;qualified+=wins}
  }
  const tradePct=!unknown && trades.length ? count*100/trades.length : null;
  const profitPct=!unknown && profit>0 ? qualified*100/profit : null;
  const passes=v=>v==null ? null : v>Number(rules.holdShare);
  return {tradePct,profitPct,unknown,tradesOk:passes(tradePct),profitOk:passes(profitPct)};
}

// Apply tiers to a working copy. Never overwrite the saved initial percentage.
export function applyPayoutTier(r,a,count) {
  const lightning=a.plan==="tradeify-lightning";
  const instant=a.plan==="pace-instant";
  if(!lightning && !instant)return;
  const automatic=instant || a.purchasedAt>"2025-09-12";
  const uncertain=lightning && (!a.purchasedAt || a.purchasedAt==="2025-09-12");
  if(uncertain && (!r.consistencySchedule || r.consistencySchedule==="auto")) {
    r.reviewPayout=true;
    r.verifySchedule=true;
  }
  if(r.consistencySchedule==="progressive" || (r.consistencySchedule!=="fixed" && automatic && Number(r.consistency)===20)){
    r.consistency=[20,25,30][Math.min(2,count)];
    r.progressive=true;
  }
  if(automatic || r.consistencySchedule==="progressive"){
    const goals={25000:instant?[2000,2000]:[1500,1000],50000:[3000,2000],100000:[6000,3500],150000:[9000,4500]};
    r.cycleGoal ??= goals[a.size]?.[count?1:0];
  }
}

export function scenario(m, nextDay=0, withdrawal=0) {
  const r=m.rules;
  const cycle=round(m.cyclePnl+nextDay), balance=round(m.balance+nextDay);
  const best=Math.max(m.bestDay,nextDay,0);
  const raw=r.consistency ? best*100/Number(r.consistency) : 0;
  const consistencyTarget=r.strictConsistency && raw ? round((Math.floor(raw*100+1e-7)+1)/100) : ceil(raw);
  const minimum=r.minPayout ? ceil(Number(r.minPayout)/(r.payoutPct ? Number(r.payoutPct)/100 : 1)-(r.balanceOffset??0)) : 0;
  const phaseWide=r.consistencyWindow==="phase";
  const prior=phaseWide ? round(m.pnl-m.cyclePnl) : 0;
  const target=round(Math.max(0,Number(r.cycleGoal)||0,minimum,r.consistency ? consistencyTarget-prior : 0,r.minBalance ? Number(r.minBalance)-balance+cycle : 0));
  const remaining=round(Math.max(0,target-cycle));
  const requiredBalance=round(balance-cycle+target);
  const floor=m.floor==null ? null : r.ddType==="static" || m.locked ? m.floor :
    Math.max(m.projected,Math.min(r.lockFloor ?? Infinity,round(balance-Number(r.dd))));
  const afterFloor=withdrawal>0 && (r.lockOnRequest || r.lockOnPayout) && r.lockFloor!=null ? Number(r.lockFloor) : floor;
  return {cycle,balance,best,floor,consistencyTarget,target,remaining,requiredBalance,
    share:ratio(best,round(cycle+prior)),overCap:!!r.dailyProfitCap && nextDay>Number(r.dailyProfitCap),
    afterBalance:round(balance-withdrawal),afterRoom:afterFloor==null ? null : round(balance-withdrawal-afterFloor)};
}

export function assess(m, trades, payments, today) {
  const r=m.rules, approved=payments.filter(p=>!p.pending);
  const last=approved.at(-1)?.date;
  const cycle=trades.filter(t=>!last || t.date>last);
  const pending=payments.some(p=>p.pending);
  const ambiguous=!!last && trades.some(t=>t.date===last);
  const duration=durationCheck(cycle,r);
  const s=scenario(m);
  const capHit=r.dailyProfitCap && m.daily.some(([date,pnl])=>(!last||date>last) && pnl>Number(r.dailyProfitCap));
  const exhausted=(!!r.maxPayouts && approved.length>=Number(r.maxPayouts)) || (!!r.lifetimeCap && m.paidOut+Number(r.minPayout||0)>Number(r.lifetimeCap));
  const nextDate=last && r.intervalDays && Number.isFinite(Date.parse(last))
    ? new Date(Date.parse(last)+Number(r.intervalDays)*86400000).toISOString().slice(0,10) : "";
  const holdBlocked=duration && (duration.tradesOk===false || duration.profitOk===false);
  const blocked=!!(m.dailyBreach || pending || exhausted || s.remaining>0 || capHit || m.cyclePnl<=0 ||
    (r.minDays && m.winDays<r.minDays) || (nextDate && today<nextDate) || holdBlocked || !m.consistencyOk);
  const incomplete=!!m.missingPnl || !!(r.intervalDays && !last) || !(r.minDays || r.minBalance || r.minPayout) || ambiguous || !!r.reviewPayout || !!(duration && (duration.tradesOk==null || duration.profitOk==null))
    || !cycle.length || cycle.some(t=>t.netPnl==null || !Number.isFinite(Number(t.netPnl)));
  const bestDate=m.bestDay>0 ? m.daily.find(([date,p])=>(r.consistencyWindow==="phase" || !last || date>last) && round(p)===m.bestDay)?.[0] : null;
  return {...s,bestDate,pending,ambiguous,duration,capHit,exhausted,nextDate,last,blocked,incomplete,
    ready:!blocked && !incomplete && !m.floorHit && !m.dailyHit,
    state:m.dailyBreach ? "Check account-ending loss" : m.floorHit ? "Check drawdown" : m.dailyHit ? r.softDaily ? "Soft limit hit" : "Daily limit hit" :
      exhausted ? "Payout limit reached" : pending ? "Payout pending" : blocked ? "Payout restricted" :
      incomplete ? "Unverified" : "Journal checks met"};
}
