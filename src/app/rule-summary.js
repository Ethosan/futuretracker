import { esc } from "./ui.js";
import { currentPhase, rulesFor } from "./model.js";

const amount = n => "$" + Number(n).toLocaleString("en-US", {maximumFractionDigits:2});
const percent = n => n + "%";
const drawdown = { eod:"End of day trailing", intraday:"Intraday trailing", static:"Static" };

// Use the saved account limits, including overrides, not just the preset.
export function ruleSummary(a, {edit=false, activeRules, hideMoney=false}={}) {
  const active = currentPhase(a)==="eval" ? "eval" : "funded";
  const section = phase => {
    const funded = phase==="funded";
    const r = edit ? a.rules?.[phase] || {} : activeRules || rulesFor(a,phase);
    const row = (key,label,format=String,note="")=>{
      const value=r[key];
      if(value==null || value==="")return "";
      const formatted=hideMoney && format===amount ? "•••" : format(value);
      const inside=`<span>${esc(label)}${note?`<small>${esc(note)}</small>`:""}</span><b>${esc(formatted)}</b>`;
      return edit ? `<button class="limit-line" type="button" data-jump="${phase}-${key}">${inside}</button>` :
        `<div class="limit-line">${inside}</div>`;
    };
    const limits=[
      !funded && row("target","Profit target",amount),
      row("dd","Max drawdown",amount,drawdown[r.ddType] || ""),
      row("lockFloor","Stops trailing at",amount),
      row("dll","Daily loss limit",amount),
      row("dailyProfitCap","Daily profit cap",amount),
      row("maxContracts","Max size"),
      row("consistency","Best day limit",percent),
      !funded && row("minDays","Minimum trading days")
    ].filter(Boolean).join("");
    const payouts=funded && [
      row("split","Profit split"),row("minPayout","Minimum payout",amount),
      row("payoutCap","Payout cap",amount),row("minBalance","Minimum balance",amount),
      row("minDays","Days per payout"),row("winningDayMin","Winning day minimum",amount),
      row("intervalDays","Days between requests"),row("maxPayouts","Maximum payouts"),
      row("holdSeconds","Hold over",v=>v+" seconds"),row("holdShare","Required share held",percent)
    ].join("");
    return `<section class="limit-group"><h4>${funded ? "Funded" : "Evaluation"} limits</h4>
      ${limits || '<p class="form-note">No limits recorded.</p>'}
      ${payouts ? '<h4>Payouts</h4>'+payouts : ""}
      ${funded && r.reviewPayout ? '<p class="form-note">Check payout eligibility with the firm.</p>' : ""}
    </section>`;
  };
  const other=active==="eval"?"funded":"eval";
  return `<div class="rules-sum">${section(active)}
    ${edit?`<details><summary>See ${other==="eval"?"evaluation":"funded"} rules</summary>${section(other)}</details>`:""}
  </div>`;
}
