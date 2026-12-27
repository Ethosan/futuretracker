// The catalogue is the source of plan URLs. These supplemental firm guides
// cover conditions that are not necessarily calculated by the journal.
import { esc } from "../format.js";
import { FIRM_PRESETS } from "./presets.js";

const guides = {
  tradeify: [["Trading rules", "https://help.tradeify.co/en/articles/12268167-essential-trading-rules-overview"]],
  topstep: [
    ["Express Funded", "https://help.topstep.com/en/articles/8284215-express-funded-account-parameters"],
    ["Payout policy", "https://help.topstep.com/en/articles/8284233-topstep-payout-policy"],
  ],
  apex: [
    ["Performance account", "https://apextraderfunding.com/help-center/eod-trailing-drawdown-accounts/eod-performance-accounts-pa/"],
    ["EOD payouts", "https://apextraderfunding.com/help-center/eod-payouts/eod-payouts/"],
  ],
  tpt: [["PRO withdrawals", "https://takeprofittraderhelp.zendesk.com/hc/en-us/articles/15172219527581-PRO-Account-Profit-Split-Withdrawal-Rules"]],
  mffu: [["Payout policy", "https://help.myfundedfutures.com/en/articles/13745661-payout-policy-overview-best-and-fastest-prop-firm-payouts"]],
  ftmo: [["Trading objectives", "https://ftmo.com/en/trading-objectives/"]],
  the5ers: [
    ["Profitable days", "https://the5ers.com/faqs/how-do-you-define-a-profitable-day-in-the-high-stakes-program/"],
    ["Drawdown", "https://the5ers.com/faqs/what-is-the-drawdown-rule-for-high-stakes/"],
  ],
  fundednext: [["Reward schedule", "https://help.fundednext.com/en/articles/10701585-how-often-will-i-receive-my-performance-reward"]],
  breakout: [["Funded agreement", "https://www.breakoutprop.com/funded-trader-agreement/"]],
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
  return [...links, ...(guides[firmId] || [])];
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
    (plan?.evaluationOnly ? '<p>Evaluation preset only. Enter funded limits separately.</p>' : '') +
    links + '</details>';
}
