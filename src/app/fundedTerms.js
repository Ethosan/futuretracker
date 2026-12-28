// Standard funded paths for the selected evaluations, checked 28 Dec 2026.
// The account size is buying power on some futures plans, not the opening
// balance. Keep dashboard-dependent conditions out of automatic eligibility.
export const apexTiers = {
  25000:  [100, [1000, 1000, 1000, 1000, 1000, 1000]],
  50000:  [250, [1500, 1500, 2000, 2500, 2500, 3000]],
  100000: [300, [2000, 2500, 2500, 3000, 4000, 4000]],
  150000: [350, [2500, 3000, 3000, 3000, 4000, 5000]],
};
const dollars = n => "$" + n.toLocaleString("en-US");

export function fundedTerms(id, { size, dd }) {
  const base = { reviewPayout: true, start: size, dd, ddType: "static", split: "80/20" };
  switch (id) {
    case "topstep": {
      const cap = { 50000: 2000, 100000: 3000, 150000: 5000 }[size];
      return { ...base, name: "Express Funded Standard", start: 0, ddType: "eod", lockFloor: 0, lockOnPayout: true,
        split: "90/10", payoutMinDays: 5, winningDayMin: 150, minPayout: 125, payoutCap: cap,
        rules: "Five winning days of $150 or more. Request 50% of balance, up to " + dollars(cap) + ", with a $125 minimum. After a payout, the floor locks at $0 and the next cycle must be profitable. Check scaling, legacy splits and promotional caps. The Consistency path has different rules." };
    }
    case "apex": {
      const [winningDayMin, caps] = apexTiers[size];
      return { ...base, name: "EOD Performance Account", ddType: "eod", lockFloor: size + 100,
        split: "100/0", payoutMinDays: 5, winningDayMin, minPayout: 500, maxPayouts: 6,
        rules: "Five days of at least " + dollars(winningDayMin) + " each. Keep " + dollars(size + dd + 100) + " after withdrawal. The minimum request is $500. Your best day must be under 50% of cycle profit. Caps for requests 1 to 6 are " + caps.map(dollars).join(", ") + ". Check your current position and daily loss tier." };
    }
    case "tpt":
      return { ...base, name: "Classic PRO", ddType: "intraday", lockFloor: size,
        rules: "Regular withdrawals can start on day one from profit above " + dollars(size + dd) + ". The trader keeps 80%. Intraday drawdown includes open positions. Check news restrictions and separate closure terms for the buffer." };
    case "mffu":
      return { ...base, name: "Rapid Sim Funded", start: 0, ddType: "intraday", lockFloor: 100,
        split: "90/10", minPayout: 500,
        rules: "Build a $2,100 buffer. Minimum request $500, first available 24 hours after the first trade and then every 24 hours. Check the live equity peak and contract tier. Tier 1 news trading is restricted." };
    case "ftmo":
      return { ...base, name: "FTMO Account 2-Step", dll: size * 0.05,
        rules: "Standard reward share 80%. Request from day 14 after your first trade with all positions and pending orders closed. Check the daily equity reset and whether scaling changes your share." };
    case "the5ers":
      return { ...base, name: "High Stakes funded",
        rules: "Initial share 80%. Check the $150 minimum and 14-day withdrawal window. The 5% daily limit depends on the higher rollover balance or equity. Scaling changes the split and requires qualifying days." };
    case "fundednext":
      return { ...base, name: "Stellar 2-Step, 21-day cycle", dll: size * 0.05,
        rules: "The first cycle runs 21 days from activation, then 14 days per profitable cycle. Base reward share 80%. Check your checkout selection and add-ons. On-demand and profitable-day options have different conditions." };
    case "fundingpips":
      return { ...base, name: "2 Step Flex Master 80%",
        rules: "Request every 14 calendar days from the first Master trade. Check the 4% daily limit against the higher opening equity or balance. Confirm the overnight and weekend restrictions for your add-ons." };
    case "breakout":
      return { ...base, name: "Classic funded",
        rules: "On-demand withdrawals. The first requires at least $50 after the split, no open positions and no breach. Check the 3% daily reset at 00:30 UTC. The optional 90% split differs from the standard 80%." };
    default:
      throw new Error("Missing funded terms for " + id);
  }
}
