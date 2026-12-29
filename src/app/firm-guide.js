// Editorial explanations keyed to the published program. Numeric account limits
// come from the saved rules. No free-form account fields enter provider context.
import { FIRM_PRESETS } from "./presets.js";
import { payoutFigures } from "./model.js";
import { pacePolicy, paceNotes } from "./pace.js";

const guides = {
  "tradeify-growth-gauntlet": [
    "The evaluation can finish in one day. Check the daily lock and the trailing floor separately.",
    "More than half of both trades and profit must come from holds longer than 10 seconds. Check any fills with missing times."
  ],
  "tradeify-select": [
    "Confirm your purchased consistency option. Passing the evaluation unlocks a choice of payout path.",
    "Check Flex versus Daily and the purchase date. The caps and buffer differ, including for accounts bought before September 2026."
  ],
  "tradeify-miami-v3": [
    "Use the target and daily loss option selected at checkout. No minimum trading days.",
    "Daily payouts use your selected split. Verify the live fund allocation separately."
  ],
  "tradeify-lightning": [
    "Lightning starts funded. Check the account stage.",
    "The fresh profit goal unlocks a request. The request cap is separate. Older purchases may use a fixed consistency schedule."
  ],
  "lucid-flex": [
    "The standard best-day threshold is 40%. Check whether you purchased the 50% option or a daily loss limit.",
    "Five qualifying days reset each cycle. Cycle profit must be positive. No separate buffer is required."
  ],
  "lucid-pro": [
    "One qualifying session can be enough. A daily loss limit and a trailing floor both apply.",
    "Protect the buffer and meet the cycle profit goal. The largest day can contribute up to 40% of cycle profit."
  ],
  "lucid-daily": [
    "Best day is limited to half of net profit. Check which daily loss option you bought.",
    "Only profit above the buffer is available. Check for positive net profit since the last payout. No funded consistency requirement."
  ],
  "lucid-direct": [
    "Direct starts funded. Check the account stage.",
    "The profit goal resets after approval. Check the new goal and the separate cap for your payout number."
  ],
  "fundednext-futures": [
    "Rapid Pro is a single evaluation. Check optional daily limits and the permitted contract size.",
    "Allow three days between rewards. The approval checks include cycle profit and best-day concentration."
  ],
  topstep: [
    "A best day above 55% of the target can increase the amount needed. Check the adjusted target in your dashboard.",
    "Express Standard uses five winning days. Express Consistency uses three days and a 40% test. Check which path and any promotional cap you selected."
  ],
  apex: [
    "The Tradovate EOD floor continues trailing in evaluation. A daily lock pauses trading for the session.",
    "Keep the safety net after withdrawing. The best day must stay strictly below half of cycle profit."
  ],
  tpt: [
    "Classic requires three active trading days. Its consistency check is separate from the drawdown limit.",
    "Classic PRO withdrawals start above the buffer. Intraday drawdown includes open positions."
  ],
  mffu: [
    "Rapid uses end-of-day drawdown in evaluation. Confirm the optional daily limit at checkout.",
    "Rapid switches to intraday trailing equity. The first request requires 24 hours since the first trade and profit above the buffer."
  ],
  ftmo: [
    "Check the current phase. The target changes after the Challenge, and Verification has its own minimum days.",
    "Close all positions and pending orders before requesting a reward. The first window starts 14 days after the first trade."
  ],
  the5ers: [
    "New High Stakes requires three profitable days per phase. Each needs at least 0.5% of the initial balance under the firm’s calculation.",
    "The minimum withdrawal is $150 after the split. Check the 14-day window and your current scaling level."
  ],
  fundednext: [
    "Each Stellar phase has its own target and trading-day count. Check whether a minimum-day waiver applies.",
    "The standard first cycle is 21 days, then 14 days. Check checkout add-ons before relying on these dates."
  ],
  fundingpips: [
    "This preset is the 80% path. The 95% option has different profitable-day requirements. Check legacy purchase terms.",
    "Confirm the Master reward cycle. Biweekly and on-demand options use different requirements."
  ],
  breakout: [
    "Classic uses a static maximum loss. The daily loss calculation resets at 00:30 UTC using the balance at that time.",
    "There is no minimum trading-day count. Verify open positions and the after-split minimum before requesting payment."
  ]
};

export function firmGuide(a,phase) {
  const firm=FIRM_PRESETS.find(f=>f.id===a?.firm);
  const plan=firm?.plans.find(p=>p.id===a.plan);
  if(!plan?.sizes.some(s=>s.size===Number(a.size))) return null;
  const key=plan.id.startsWith("tradeify-select-") ? "tradeify-select" : plan.id;
  const guide=guides[key] || guides[firm.id];
  const live=phase==="live";
  return {
    name:plan.name, firm:firm.name, checked:plan.checked,
    note:live ? "Check the live agreement. Simulated funded terms may differ." :
      guide?.[phase==="eval"?0:1] || "",
  };
}

const currency=n=>Number(n).toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2});
export function guideTopic(question) {
  if (/commission|hedg|prohibited|copy trad|news trad|overnight|weekend|cutoff|trading hours|\bkyc\b/i.test(question)) return "policy";
  if (/contract|scal(?:e|ing)|position size/i.test(question)) return "size";
  if (/drawdown|daily loss|\bdll\b|floor|buffer/i.test(question)) return "risk";
  if (/consistency|best day|winning day|profitable day|minimum days/i.test(question)) return "days";
  if (/payout|withdraw|reward cycle|how (?:do|can) i qualify/i.test(question)) return "payout";
  if (/account rules|pace rules|firm rules|plan rules|profit target|discipline score|how (?:do|can) i pass/i.test(question)) return "overview";
  return "";
}

// One topic per reply. Unknowns stay visible, especially for funded path variants.
export function ruleReply(a,m,question) {
  const guide=firmGuide(a,m?.phase), topic=guideTopic(question);
  if(!guide || !topic || !m) return null;
  const r=m.rules, funded=m.phase==="funded";
  const pace=a.firm==="pace";
  const challenge=a.plan==="pace-discipline";
  const details=pace ? paceNotes(a,m) : [];
  const planNote=guide.note || (challenge ? details.join(" ") : "");
  const lines=[];
  const add=(key,value)=>{ if(value!=null && value!=="") lines.push([key,String(value)]); };
  if(topic==="policy"){
    if(!pace || challenge) return {topic,lines,detail:"Check the current trading policy in the firm’s official rules."};
    const key=/commission/i.test(question)?"costs":/news/i.test(question)?"news":/hedg|copy trad/i.test(question)?"hedge":/prohibited|kyc/i.test(question)?"review":"hours";
    return {topic,lines,detail:pacePolicy[key]};
  }
  if(topic==="size"){
    add("Estimated size",m.earnedContracts);
    add("Contract ceiling",r.maxContracts);
    return {topic,lines,detail:m.earnedContracts ? (r.microOnly?"Micros only. Size follows realized profit.":"Earned at the close and available next session.") : "Confirm the active tier on the firm dashboard."};
  }
  if(topic==="risk"){
    if(!m.missingPnl && m.room!=null) add("Estimated floor room",currency(m.room));
    if(m.dll!=null) add("Daily limit",currency(m.dll));
    if(r.buffer) add("Protected balance",currency(r.buffer));
    return {topic,lines,detail:m.dailyBreach?"Recorded losses reached an account-ending limit. Check your status.":
      r.hardDaily?"Reaching the daily limit ends this account. Include open losses.":
      r.softDaily?"Hitting the daily limit pauses trading. Check live equity with the firm.":"Closed trades cannot show live equity. Verify remaining room with the firm."};
  }
  if(m.phase==="live") return {topic,lines,detail:planNote};
  if(!funded && topic==="payout") return {topic,lines,detail:"This account is in evaluation. Payout checks begin after funding."};
  if(!funded && m.target) add("Evaluation target",currency(m.target));
  if(!funded && m.minDays!=null) add("Minimum days",m.minDays);
  if(funded && m.minDays) add("Winning days",(m.missingPnl?"Unknown":m.winDays)+" / "+m.minDays+(r.winningDayMin?" at "+currency(r.winningDayMin)+" each":""));
  if(m.consistencyLimit) add("Best day",(r.strictConsistency?"Under ":"Up to ")+m.consistencyLimit+"%");
  if(funded && r.buffer) add("Protected balance",currency(r.buffer));
  if(funded && topic==="payout") {
    if(r.shares) add("Share tiers",r.shares.map((v,i)=>currency(v)+" at "+[35,50,75,100][i]+"%").join(", "));
    if(r.minPayout) add("Minimum request",currency(r.minPayout));
    if(r.payoutCap) add("Request cap",currency(r.payoutCap));
    if(!m.missingPnl && (r.buffer || r.paceCaps) && m.guard?.ready) {
      const quote=payoutFigures(r,m.cyclePnl);
      add("Estimated gross",currency(quote.gross));
      add("After split",currency(quote.net));
    }
    if (!m.missingPnl && m.guard?.remaining>0) add("Profit still needed",currency(m.guard.remaining));
  }
  const detail=m.missingPnl ? "Fill in missing results before relying on eligibility." :
    m.dailyBreach || m.floorHit ? "Check the recorded limit hit with the firm before relying on these targets." :
    m.guard?.pending ? "A request is already pending. Check its status with the firm." :
    m.guard?.exhausted ? "The recorded payout limit has been reached." :
    planNote || (r.buffer ? "Only profit above the buffer is available. The usual 50% step does not apply." :
    r.paceCaps ? "The gross request uses half of eligible profit, subject to cycle and lifetime limits. The split comes last." :
    r.shares ? "One open request at a time. A payout down to the floor closes the account." :
    funded ? "Check the firm dashboard for final eligibility." : "Close positions and check the passing conditions with the firm.");
  return {topic,lines,detail};
}
