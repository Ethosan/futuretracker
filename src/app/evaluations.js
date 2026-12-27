import { fundedTerms } from "./fundedTerms.js";

// Selected USD evaluations. Each phase starts a separate journal. A daily
// equity-based limit cannot be inferred from closed trades alone.
function challenge(id, name, site, program, sizes, targets, loss, daily, minDays, notes, source) {
  return {
    id, name, site,
    plans: targets.map((target, i) => ({
      id: id + "-phase-" + (i + 1),
      name: program + (targets.length > 1 ? " - Phase " + (i + 1) : ""),
      type: "eval", checked: "2026-12-28", notes, sources: [source],
      sizes: sizes.map(k => ({
        size: k * 1000, target: k * 10 * target, dd: k * 10 * loss,
        ddType: "static", dll: daily ? k * 10 * daily : null, minDays,
      })),
    })),
  };
}

function futures(id, name, site, program, notes, sources, rows) {
  return {
    id, name, site,
    plans: [{
      id: id + "-eval", name: program, type: "eval", checked: "2026-12-28", notes, sources,
      sizes: rows.map(([size, target, dd, extra]) => ({ size, target, dd, ddType: "eod", ...extra })),
    }],
  };
}

const evaluations = [
  futures("topstep", "Topstep", "https://topstep.com", "Trading Combine",
    "The loss floor stops at the starting balance. A best day above 55% of the target can raise your target. Check the dashboard for rounding and any optional daily limit.",
    ["https://help.topstep.com/en/articles/8284197-trading-combine-parameters", "https://help.topstep.com/en/articles/8284204-what-is-the-maximum-loss-limit"],
    [[50000, 3000, 2000, { lockFloor: 50000, minDays: 2, consistency: 55, maxContracts: "5 mini / 50 micro" }],
     [100000, 6000, 3000, { lockFloor: 100000, minDays: 2, consistency: 55, maxContracts: "10 mini / 100 micro" }],
     [150000, 9000, 4500, { lockFloor: 150000, minDays: 2, consistency: 55, maxContracts: "15 mini / 150 micro" }]]),
  futures("apex", "Apex Trader Funding", "https://apextraderfunding.com", "EOD - Tradovate",
    "30-day evaluation. The floor trails indefinitely on Tradovate. The daily limit pauses trading for the session. Rithmic and WealthCharts use different floor rules.",
    ["https://apextraderfunding.com/help-center/eod-accounts/eod-evaluations/", "https://apextraderfunding.com/help-center/eod-trailing-drawdown-accounts/eod-drawdown-explained/"],
    [[25000, 1500, 1000, { lock: "Never locks in evaluation", dll: 500, maxContracts: "4" }],
     [50000, 3000, 2000, { lock: "Never locks in evaluation", dll: 1000, maxContracts: "6" }],
     [100000, 6000, 3000, { lock: "Never locks in evaluation", dll: 1500, maxContracts: "8" }],
     [150000, 9000, 4000, { lock: "Never locks in evaluation", dll: 2000, maxContracts: "12" }]]),
  futures("tpt", "Take Profit Trader", "https://takeprofittrader.com", "Classic Test",
    "The Test uses end-of-day drawdown with a floor capped at the starting balance. The daily profit cap is $10,000. PRO switches to intraday drawdown.",
    ["https://takeprofittrader.com/blog/plans", "https://takeprofittraderhelp.zendesk.com/hc/en-us/articles/15170265979165-Rule-3-Stay-Within-Your-Drawdown-and-Daily-Loss-Limit"],
    [[25000, 1500, 1000, { lockFloor: 25000, minDays: 3, consistency: 50, maxContracts: "3 mini / 30 micro" }],
     [50000, 3000, 2000, { lockFloor: 50000, minDays: 3, consistency: 50, maxContracts: "6 mini / 60 micro" }],
     [150000, 9000, 4500, { lockFloor: 150000, minDays: 3, consistency: 50, maxContracts: "12 mini / 120 micro" }]]),
  futures("mffu", "My Funded Futures", "https://myfundedfutures.com", "Rapid 50K",
    "Standard evaluation without the optional daily loss limit. Confirm contract limits for your purchase date. Sim funded drawdown trails intraday.",
    ["https://help.myfundedfutures.com/en/articles/13134709-rapid-plan-50k-a-comprehensive-look", "https://help.myfundedfutures.com/en/articles/8348565-end-of-day-eod-drawdown-explained"],
    [[50000, 3000, 2000, { minDays: 2, consistency: 50 }]]),
  challenge("ftmo", "FTMO", "https://ftmo.com", "FTMO 2-Step", [10, 25, 50, 100, 200], [10, 5], 10, 5, 4,
    "Track each phase separately. Check open equity and the daily reset on the FTMO dashboard.",
    "https://ftmo.com/en/2-step-challenge/"),
  challenge("the5ers", "The5ers", "https://the5ers.com", "New High Stakes", [5, 10, 25, 50, 100], [10, 5], 10, null, null,
    "Each phase needs three qualifying profitable days. Check these and the 5% daily limit based on rollover equity or balance with The5ers.",
    "https://www.the5ers.com/high-stakes/"),
  challenge("fundednext", "FundedNext", "https://fundednext.com", "Stellar 2-Step", [6, 15, 25, 50, 100, 200], [8, 5], 10, 5, 5,
    "Standard CFD challenge without add-ons. Track phases separately and verify open equity at the daily reset.",
    "https://help.fundednext.com/en/articles/17255124-stellar-2-step-challenge"),
  challenge("fundingpips", "FundingPips", "https://fundingpips.com", "2 Step Flex 80%", [5, 10, 25, 50, 100], [10, 8], 12, null, 1,
    "80% split option only. Check the 4% daily limit on the higher of opening balance and equity. Start a new journal for each phase.",
    "https://help.fundingpips.com/hc/en-us/articles/47835196271249-2-Step-Flex"),
  challenge("breakout", "Breakout", "https://breakoutprop.com", "1-Step Classic", [5, 10, 25, 50, 100], [10], 6, null, null,
    "Crypto evaluation. The 3% daily limit resets at 00:30 UTC using the balance then. Check live equity on Breakout.",
    "https://www.breakoutprop.com/program-rules/"),
];

export const EVALUATIONS = evaluations.map(firm => ({
  ...firm,
  plans: firm.plans.map(plan => ({
    ...plan,
    sizes: plan.sizes.map(row => ({ ...row, funded: fundedTerms(firm.id, row) })),
  })),
}));
