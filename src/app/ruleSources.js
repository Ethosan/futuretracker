// The catalogue is the source of plan URLs. These supplemental firm guides
// cover conditions that are not necessarily calculated by the journal.
import { esc } from "../format.js";
import { FIRM_PRESETS } from "./presets.js";

export const RULE_GUIDES = {
  tradeify: [["Trading rules", "https://help.tradeify.co/en/articles/12268167-essential-trading-rules-overview"]],
  topstep: [
    ["Express Funded", "https://help.topstep.com/en/articles/8284215-express-funded-account-parameters"],
    ["Payout policy", "https://help.topstep.com/en/articles/8284233-topstep-payout-policy"],
  ],
  apex: [
    ["Performance account", "https://apextraderfunding.com/help-center/eod-trailing-drawdown-accounts/eod-performance-accounts-pa/"],
    ["EOD payouts", "https://apextraderfunding.com/help-center/eod-payouts/eod-payouts/"],
  ],
  tpt: [["PRO rules", "https://takeprofittraderhelp.zendesk.com/hc/en-us/articles/15171769361053-PRO-Account-Rules"], ["PRO withdrawals", "https://takeprofittraderhelp.zendesk.com/hc/en-us/articles/15172219527581-PRO-Account-Profit-Split-Withdrawal-Rules"]],
  mffu: [["Payout policy", "https://help.myfundedfutures.com/en/articles/13745661-payout-policy-overview-best-and-fastest-prop-firm-payouts"]],
  ftmo: [["Rewards", "https://ftmo.com/en/faq/how-do-i-withdraw-my-profits/"], ["Trading objectives", "https://ftmo.com/en/trading-objectives/"]],
  the5ers: [
    ["Payouts", "https://the5ers.com/faqs/payout-policy-and-hub-credit-in-the-high-stakes-program/"],
    ["Minimum withdrawal", "https://the5ers.com/faqs/what-are-the-minimum-withdrawal-amounts-and-limits/"],
    ["Profitable days", "https://the5ers.com/faqs/how-do-you-define-a-profitable-day-in-the-high-stakes-program/"],
    ["Drawdown", "https://the5ers.com/faqs/what-is-the-drawdown-rule-for-high-stakes/"],
  ],
  fundednext: [["Reward schedule", "https://help.fundednext.com/en/articles/10701585-how-often-will-i-receive-my-performance-reward"]],
  breakout: [["How it works", "https://www.breakoutprop.com/how-it-works/"], ["Funded agreement", "https://www.breakoutprop.com/funded-trader-agreement/"]],
};

function topic(url) {
  if (url.includes("300k-select")) return "300K rules";
  if (url.includes("meet-the-growth")) return "Plan changes";
  if (/payout|12945796/.test(url)) return "Payouts";
  if (/drawdown|maximum-loss/.test(url)) return "Drawdown";
  if (url.includes("daily-loss")) return "Daily loss";
  if (url.includes("pricing")) return "Pricing";
  if (url.includes("live-structure")) return "Live accounts";
  if (url.includes("funded-account")) return "Funded rules";
  if (url.endsWith("/faq")) return "FAQ";
  return "Plan rules";
}

export function ruleSources(firmId, planId, size) {
  const firm = FIRM_PRESETS.find(f => f.id === firmId);
  const plan = firm?.plans.find(p => p.id === planId);
  if (!plan) return firm ? [["Firm website", firm.site]] : [];
  const links = [];
  for (const url of plan.sources) {
    const tier = /-(\d+)k-account-rules/.exec(url);
    if (tier && size && Number(tier[1]) * 1000 !== Number(size)) continue;
    if (url.includes("300k-select") && (size ? Number(size) !== 300000 : !plan.sizes.some(s => s.size === 300000))) continue;
    links.push([tier ? tier[1] + "K rules" : topic(url), url]);
  }
  return [...links, ...(RULE_GUIDES[firmId] || [])];
}

export function ruleLinks(firmId, planId, size) {
  const links = ruleSources(firmId, planId, size);
  if (!links.length) return "";
  return '<div class="rule-links">' + links.map(([label, url]) =>
    '<a class="btn small" target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(label) + ' <span aria-hidden="true">&#8599;</span></a>'
  ).join("") + '</div>';
}

export function accountSources(account) {
  const plan = FIRM_PRESETS.find(f => f.id === account.firm)?.plans.find(p => p.id === account.plan);
  const links = ruleLinks(account.firm, account.plan, account.size);
  if (!links) return "";
  return '<details class="rule-sources"><summary>' + (plan ? 'Official rules' : 'Firm website') + '</summary>' +
    (plan ? '<b>' + esc(plan.name) + '</b>' : '') +
    (plan ? fundedGuide(plan, account.size) : "") +
    links + '</details>';
}

export function fundedGuide(plan, size) {
  const money = n => "$" + n.toLocaleString("en-US");
  return plan.sizes.filter(row => row.funded && (!size || row.size === Number(size))).map(row => {
    const f = row.funded;
    const type = { eod: "end of day", intraday: "intraday", static: "static" }[f.ddType || row.ddType || "eod"];
    const facts = ["Start " + money(f.start ?? row.size)];
    if (f.dd ?? row.dd) facts.push("Drawdown " + money(f.dd ?? row.dd) + " (" + type + ")");
    if (f.dll) facts.push("Daily loss " + money(f.dll));
    if (f.split) facts.push("Split " + f.split);
    return `<details class="funded-guide"><summary>${money(row.size)} &middot; Funded rules</summary>
      <p><b>${esc(f.name || plan.name)}</b></p><p>${esc(facts.join(" / "))}</p>
      <p>${esc(f.rules)}</p>${f.reviewPayout ? "<p>Confirm eligibility with the firm. Floe tracks closed trades and cannot verify live equity or payout approval.</p>" : ""}</details>`;
  }).join("");
}
