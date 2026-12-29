import { EVALUATIONS } from "./evaluations.js";

// Original prop firm plan presets, researched on each firm's own site on 2026-12-25.
// Rules change: each account keeps its own copy of the rules it was bought under, which you can edit.
// Only firms' own pages are used. Lucid doesn't publish prices on pages Floe can read, so its plans have none.
export const PRESETS_CHECKED = "2026-12-25";
export const FIRM_PRESETS = [
 {
  "id": "tradeify",
  "name": "Tradeify",
  "site": "https://tradeify.co",
  "plans": [
   {
    "id": "tradeify-growth-gauntlet",
    "name": "Growth Gauntlet",
    "checked": "2026-12-29",
    "type": "eval",
    "notes": "Replaced legacy Growth for new purchases (Dec 2026). Prices include current 30% promo (help-center figures). Eval: no consistency, no min days, no time limit, at least 1 trade/week, flat by 4:45 PM ET, news trading allowed. Failed eval closes (no reset). Up to 5 active Gauntlets per household on top of 5 sim-funded accounts; 15 evals/month purchase cap; 5-account bundle 5% off.",
    "sources": [
     "https://help.tradeify.co/en/articles/19080820-growth-gauntlet-faq",
     "https://help.tradeify.co/en/articles/19156708-meet-the-growth-gauntlet-and-miami-plan-v3",
     "https://help.tradeify.co/en/articles/14369021-tradeify-pricing-reference",
     "https://help.tradeify.co/en/articles/10495897-rules-trailing-max-drawdowns"
    ],
    "sizes": [
     {
      "size": 10000,
      "price": 32,
      "billing": "one-time",
      "activationFee": 0,
      "target": 1000,
      "dd": 600,
      "ddType": "eod",
      "lock": "Never locks in evaluation. Funded: locks when EOD balance reaches $10,700 (or on first payout request), floor fixed at $10,100.",
      "dll": 300,
      "maxContracts": "5 micros",
      "funded": {
       "dd": 600,
       "ddType": "eod",
       "dll": 300,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 100,
       "payoutCap": 500,
       "maxPayouts": 5,
       "rules": "Soft daily loss limit starts $300, rises to $600 once balance reaches $10,600 (6% profit), next session. Payout every 3 days. Minimum payout $100. Up to $500 per payout. Max 5 payouts (gross $2,500), account closes on 5th approved payout. Hold a balance of at least $11,000 until approval. Payout consistency 40% (best day vs profit since last payout; blocks request only). 10-second rule: more than 50% of trades and profit from trades held longer than 10 seconds. No minimum trading days. No resets. No live path (does not count toward Elite Live)."
      }
     },
     {
      "size": 25000,
      "price": 62,
      "billing": "one-time",
      "activationFee": 0,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Never locks in evaluation. Funded: locks when EOD balance reaches $26,100 (or on first payout request), floor fixed at $25,100.",
      "dll": 600,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "dll": 600,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 250,
       "payoutCap": 1000,
       "maxPayouts": 5,
       "rules": "Soft daily loss limit starts $600, rises to $1,000 once balance reaches $26,500 (6% profit), next session. Payout every 3 days. Minimum payout $250. Up to $1,000 per payout. Max 5 payouts (gross $5,000), account closes on 5th approved payout. Hold a balance of at least $26,500 until approval. Payout consistency 40% (best day vs profit since last payout; blocks request only). 10-second rule: more than 50% of trades and profit from trades held longer than 10 seconds. No minimum trading days. No resets. No live path (does not count toward Elite Live)."
      }
     },
     {
      "size": 50000,
      "price": 95,
      "billing": "one-time",
      "activationFee": 0,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "Never locks in evaluation. Funded: locks when EOD balance reaches $52,100 (or on first payout request), floor fixed at $50,100.",
      "dll": 1250,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "dll": 1250,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 1500,
       "maxPayouts": 5,
       "rules": "Soft daily loss limit starts $1,250, rises to $2,000 once balance reaches $53,000 (6% profit), next session. Payout every 3 days. Minimum payout $500. Up to $1,500 per payout. Max 5 payouts (gross $7,500), account closes on 5th approved payout. Hold a balance of at least $53,000 until approval. Payout consistency 40% (best day vs profit since last payout; blocks request only). 10-second rule: more than 50% of trades and profit from trades held longer than 10 seconds. No minimum trading days. No resets. No live path (does not count toward Elite Live)."
      }
     },
     {
      "size": 100000,
      "price": 170,
      "billing": "one-time",
      "activationFee": 0,
      "target": 6000,
      "dd": 3500,
      "ddType": "eod",
      "lock": "Never locks in evaluation. Funded: locks when EOD balance reaches $103,600 (or on first payout request), floor fixed at $100,100.",
      "dll": 2500,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3500,
       "ddType": "eod",
       "dll": 2500,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 2000,
       "maxPayouts": 5,
       "rules": "Soft daily loss limit starts $2,500, rises to $3,500 once balance reaches $106,000 (6% profit), next session. Payout every 3 days. Minimum payout $1,000. Up to $2,000 per payout. Max 5 payouts (gross $10,000), account closes on 5th approved payout. Hold a balance of at least $104,500 until approval. Payout consistency 40% (best day vs profit since last payout; blocks request only). 10-second rule: more than 50% of trades and profit from trades held longer than 10 seconds. No minimum trading days. No resets. No live path (does not count toward Elite Live)."
      }
     },
     {
      "size": 150000,
      "price": 269,
      "billing": "one-time",
      "activationFee": 0,
      "target": 9000,
      "dd": 5000,
      "ddType": "eod",
      "lock": "Never locks in evaluation. Funded: locks when EOD balance reaches $155,100 (or on first payout request), floor fixed at $150,100.",
      "dll": 3750,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 5000,
       "ddType": "eod",
       "dll": 3750,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 1500,
       "payoutCap": 2500,
       "maxPayouts": 5,
       "rules": "Soft daily loss limit starts $3,750, rises to $5,000 once balance reaches $159,000 (6% profit), next session. Payout every 3 days. Minimum payout $1,500. Up to $2,500 per payout. Max 5 payouts (gross $12,500), account closes on 5th approved payout. Hold a balance of at least $156,500 until approval. Payout consistency 40% (best day vs profit since last payout; blocks request only). 10-second rule: more than 50% of trades and profit from trades held longer than 10 seconds. No minimum trading days. No resets. No live path (does not count toward Elite Live)."
      }
     }
    ]
   },
   {
    "id": "tradeify-select-40",
    "name": "Select (40% consistency - standard)",
    "type": "eval",
    "notes": "Payout policy (Flex or Daily) chosen after passing, permanent per account; 'funded' = Flex, both in fundedVariants. Eval drawdown EOD trailing but enforced in real time; eval has no DLL (except 300K). Max 5 sim-funded accounts. 50K bought before new dashboard keeps $2,500 target. Funded Reset available (Select-only, see Funded Reset FAQ; price not captured).",
    "sources": [
     "https://help.tradeify.co/en/articles/12853921-select-evaluation-accounts",
     "https://help.tradeify.co/en/articles/12853966-select-flex-and-select-daily-payout-policies",
     "https://help.tradeify.co/en/articles/14369021-tradeify-pricing-reference",
     "https://help.tradeify.co/en/articles/17845238-300k-select-account-permanent-plan"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 109,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 75,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1250,
       "winningDayMin": 100,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $100 each. Up to 50% of total profit, up to $1,250 per payout (accounts bought on/after 2026-09-01; earlier: $1,250). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 50000,
      "price": 174,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 119,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 2500,
       "winningDayMin": 150,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $150 each. Up to 50% of total profit, up to $2,500 per payout (accounts bought on/after 2026-09-01; earlier: $3,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 100000,
      "price": 265,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 169,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 3500,
       "winningDayMin": 200,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $200 each. Up to 50% of total profit, up to $3,500 per payout (accounts bought on/after 2026-09-01; earlier: $4,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 150000,
      "price": 369,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 239,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 4500,
       "winningDayMin": 250,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $250 each. Up to 50% of total profit, up to $4,500 per payout (accounts bought on/after 2026-09-01; earlier: $5,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 300000,
      "price": 570,
      "billing": "one-time",
      "activationFee": 0,
      "target": 14000,
      "dd": 8000,
      "ddType": "eod",
      "lock": "No lock in eval; funded lock at $300,100 floor.",
      "dll": 4000,
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "16 minis / 160 micros",
      "funded": {
       "dd": 8000,
       "ddType": "eod",
       "dll": 4000,
       "split": "90/10",
       "payoutMinDays": 5,
       "payoutCap": 10000,
       "winningDayMin": 750,
       "rules": "Select Flex 300K: a winning day is at least $750. Payout every 5 winning days. Up to 50% of profit, up to $10,000 per payout. Contract size starts at 3 minis or 30 micros and scales to 16 minis or 160 micros. Locks at $300,100 once end-of-day balance reaches $308,100 (or on Flex payout approval). Minimum payout not stated."
      }
     }
    ]
   },
   {
    "id": "tradeify-select-30",
    "name": "Select (30% consistency option)",
    "type": "eval",
    "notes": "Payout policy (Flex or Daily) chosen after passing, permanent per account; 'funded' = Flex, both in fundedVariants. Eval drawdown EOD trailing but enforced in real time; eval has no DLL (except 300K). Max 5 sim-funded accounts. 50K bought before new dashboard keeps $2,500 target. Funded Reset available (Select-only, see Funded Reset FAQ; price not captured).",
    "sources": [
     "https://help.tradeify.co/en/articles/12853921-select-evaluation-accounts",
     "https://help.tradeify.co/en/articles/12853966-select-flex-and-select-daily-payout-policies",
     "https://help.tradeify.co/en/articles/14369021-tradeify-pricing-reference",
     "https://help.tradeify.co/en/articles/17845238-300k-select-account-permanent-plan"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 99,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 69,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 30,
      "minDays": 4,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1250,
       "winningDayMin": 100,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $100 each. Up to 50% of total profit, up to $1,250 per payout (accounts bought on/after 2026-09-01; earlier: $1,250). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 50000,
      "price": 145,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 105,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 30,
      "minDays": 4,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 2500,
       "winningDayMin": 150,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $150 each. Up to 50% of total profit, up to $2,500 per payout (accounts bought on/after 2026-09-01; earlier: $3,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 100000,
      "price": 229,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 164,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 30,
      "minDays": 4,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 3500,
       "winningDayMin": 200,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $200 each. Up to 50% of total profit, up to $3,500 per payout (accounts bought on/after 2026-09-01; earlier: $4,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 150000,
      "price": 319,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 225,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 30,
      "minDays": 4,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 4500,
       "winningDayMin": 250,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $250 each. Up to 50% of total profit, up to $4,500 per payout (accounts bought on/after 2026-09-01; earlier: $5,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     }
    ]
   },
   {
    "id": "tradeify-select-50",
    "name": "Select (50% consistency add-on)",
    "type": "eval",
    "notes": "Payout policy (Flex or Daily) chosen after passing, permanent per account; 'funded' = Flex, both in fundedVariants. Eval drawdown EOD trailing but enforced in real time; eval has no DLL (except 300K). Max 5 sim-funded accounts. 50K bought before new dashboard keeps $2,500 target. Funded Reset available (Select-only, see Funded Reset FAQ; price not captured).",
    "sources": [
     "https://help.tradeify.co/en/articles/12853921-select-evaluation-accounts",
     "https://help.tradeify.co/en/articles/12853966-select-flex-and-select-daily-payout-policies",
     "https://help.tradeify.co/en/articles/14369021-tradeify-pricing-reference",
     "https://help.tradeify.co/en/articles/17845238-300k-select-account-permanent-plan"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 135,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 90,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1250,
       "winningDayMin": 100,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $100 each. Up to 50% of total profit, up to $1,250 per payout (accounts bought on/after 2026-09-01; earlier: $1,250). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 50000,
      "price": 216,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 152,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 2000,
       "winningDayMin": 150,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $150 each. Up to 50% of total profit, up to $2,000 per payout (accounts bought on/after 2026-09-01; earlier: $3,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 100000,
      "price": 329,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 230,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 3000,
       "winningDayMin": 200,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $200 each. Up to 50% of total profit, up to $3,000 per payout (accounts bought on/after 2026-09-01; earlier: $4,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     },
     {
      "size": 150000,
      "price": 459,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 319,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "No lock in evaluation; funded locks at start+$100 once EOD balance exceeds drawdown+$100 (or on payout request).",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 4000,
       "winningDayMin": 250,
       "rules": "Select Flex (5-day): payout every 5 winning days of at least $250 each. Up to 50% of total profit, up to $4,000 per payout (accounts bought on/after 2026-09-01; earlier: $5,000). Minimum payout $250. No buffer. No daily loss limit. No funded consistency. Positive net profit required each cycle after first payout. Live consideration after 3 payouts on one account or 10 total since last live transition."
      }
     }
    ]
   },
   {
    "id": "tradeify-miami-v3",
    "name": "Miami Plan v3",
    "type": "eval",
    "notes": "Customizable eval (size, DLL none/soft, target 5/6/7%, split 70/80/90). Same-day activation. Soft DLL dollar amounts not published. 15 Miami purchases/month cap; counts toward 5 sim-funded limit. Described as experimental (pre-live payout thresholds may change).",
    "sources": [
     "https://help.tradeify.co/en/articles/19156355-miami-plan-v3-customize-your-account",
     "https://help.tradeify.co/en/articles/19156708-meet-the-growth-gauntlet-and-miami-plan-v3",
     "https://help.tradeify.co/en/articles/10468321-rules-daily-loss-limit"
    ],
    "sizes": [
     {
      "size": 10000,
      "price": 134,
      "billing": "one-time",
      "activationFee": 0,
      "target": 600,
      "dd": 500,
      "ddType": "static",
      "lock": "Static drawdown (no trailing).",
      "maxContracts": "10 micros",
      "funded": {
       "dd": 500,
       "ddType": "static",
       "split": "70/80/90% chosen at checkout (10% of each payout to Live Fund; Tradeify gets remainder)",
       "minPayout": 200,
       "rules": "Daily payouts any time, no cycle. Minimum payout $200. No per-payout cap. Up to $20,000 total payouts per account. Live Fund (10% share) capped $5,000. Move to Miami Live at $20k gross on one account or $50k gross total (live starts with Live Fund balance, static drawdown, split over 2 accounts; all sim accounts close) or withdraw 50% of Live Fund instead. Max 5 funded at this size."
      }
     },
     {
      "size": 25000,
      "price": 258,
      "billing": "one-time",
      "activationFee": 0,
      "target": 1500,
      "dd": 1000,
      "ddType": "static",
      "lock": "Static drawdown (no trailing).",
      "maxContracts": "20 micros",
      "funded": {
       "dd": 1000,
       "ddType": "static",
       "split": "70/80/90% chosen at checkout (10% of each payout to Live Fund; Tradeify gets remainder)",
       "minPayout": 400,
       "rules": "Daily payouts any time, no cycle. Minimum payout $400. No per-payout cap. Up to $20,000 total payouts per account. Live Fund (10% share) capped $5,000. Move to Miami Live at $20k gross on one account or $50k gross total (live starts with Live Fund balance, static drawdown, split over 2 accounts; all sim accounts close) or withdraw 50% of Live Fund instead. Max 3 funded at this size."
      }
     },
     {
      "size": 50000,
      "price": 414,
      "billing": "one-time",
      "activationFee": 0,
      "target": 3500,
      "dd": 1500,
      "ddType": "static",
      "lock": "Static drawdown (no trailing).",
      "maxContracts": "30 micros",
      "funded": {
       "dd": 1500,
       "ddType": "static",
       "split": "70/80/90% chosen at checkout (10% of each payout to Live Fund; Tradeify gets remainder)",
       "minPayout": 600,
       "rules": "Daily payouts any time, no cycle. Minimum payout $600. No per-payout cap. Up to $20,000 total payouts per account. Live Fund (10% share) capped $5,000. Move to Miami Live at $20k gross on one account or $50k gross total (live starts with Live Fund balance, static drawdown, split over 2 accounts; all sim accounts close) or withdraw 50% of Live Fund instead. Max 2 funded at this size."
      }
     }
    ]
   },
   {
    "id": "tradeify-lightning",
    "name": "Lightning Funded",
    "type": "instant",
    "notes": "Straight-to-funded, no resets. 100K drawdown $3,500 applies to purchases on/after 2026-11-23 (article table still shows $4,000 and lock $104,100 for earlier). 150K bought before Mar 31 has $3,750 DLL; legacy 150K $6,000 DD. Accounts bought before 2025-09-12 have higher position limits and flat 20% consistency.",
    "sources": [
     "https://help.tradeify.co/en/articles/10495938-lightning-funded-accounts",
     "https://help.tradeify.co/en/articles/10495932-lightning-funded-account-payout-policy",
     "https://help.tradeify.co/en/articles/14369021-tradeify-pricing-reference",
     "https://help.tradeify.co/en/articles/10495897-rules-trailing-max-drawdowns"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 345,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 1000,
      "ddType": "eod",
      "lock": "EOD trailing (enforced real-time); locks at start+$100 once EOD balance reaches $26,100 or on payout request.",
      "consistency": 20,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 1000,
       "rules": "Profit goal $1,500 for payout 1, $1,000 from payout 2 (resets each payout, no carryover). Consistency limit (best day against the goal) of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Minimum payout $1,000 (25K fixed at $1,000). Up to $1,000 on every payout. No minimum days. Soft daily loss limit rises at 6% profit. May be moved to live after any payout (discretionary)."
      }
     },
     {
      "size": 50000,
      "price": 492,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 2000,
      "ddType": "eod",
      "lock": "EOD trailing (enforced real-time); locks at start+$100 once EOD balance reaches $52,100 or on payout request.",
      "dll": 1250,
      "consistency": 20,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "dll": 1250,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 2000,
       "rules": "Profit goal $3,000 for payout 1, $2,000 from payout 2 (resets each payout, no carryover). Consistency limit (best day against the goal) of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Minimum payout $1,000 (25K fixed at $1,000). Up to $2,000 on payouts 1 to 3, then $2,500 from payout 4. No minimum days. Soft daily loss limit rises at 6% profit. May be moved to live after any payout (discretionary)."
      }
     },
     {
      "size": 100000,
      "price": 660,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 3500,
      "ddType": "eod",
      "lock": "EOD trailing (enforced real-time); locks at start+$100 once EOD balance reaches $104,100 or on payout request.",
      "dll": 2250,
      "consistency": 20,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3500,
       "ddType": "eod",
       "dll": 2250,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 2500,
       "rules": "Profit goal $6,000 for payout 1, $3,500 from payout 2 (resets each payout, no carryover). Consistency limit (best day against the goal) of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Minimum payout $1,000 (25K fixed at $1,000). Up to $2,500 on payouts 1 to 3, then $3,000 from payout 4. No minimum days. Soft daily loss limit rises at 6% profit. May be moved to live after any payout (discretionary)."
      }
     },
     {
      "size": 150000,
      "price": 796,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 5250,
      "ddType": "eod",
      "lock": "EOD trailing (enforced real-time); locks at start+$100 once EOD balance reaches $155,350 or on payout request.",
      "dll": 3000,
      "consistency": 20,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 5250,
       "ddType": "eod",
       "dll": 3000,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 3000,
       "rules": "Profit goal $9,000 for payout 1, $4,500 from payout 2 (resets each payout, no carryover). Consistency limit (best day against the goal) of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Minimum payout $1,000 (25K fixed at $1,000). Up to $3,000 on payouts 1 to 3, then $3,500 from payout 4. No minimum days. Soft daily loss limit rises at 6% profit. May be moved to live after any payout (discretionary)."
      }
     }
    ]
   }
  ]
 },
 {
  "id": "pace",
  "name": "Pace Futures",
  "site": "https://pacefutures.com",
  "plans": [
   {
    "id": "pace-standard",
    "checked": "2026-12-29",
    "name": "Standard",
    "type": "eval",
    "notes": "In the evaluation, the daily loss limit counts closed trades and open losses from 6 PM to 6 PM ET. Hitting it closes positions and locks trading until 6 PM; the account stays active.",
    "sources": [
     "https://pacefutures.com/rules?article=standard-25k-account-rules",
     "https://pacefutures.com/rules?article=standard-50k-account-rules",
     "https://pacefutures.com/rules?article=standard-100k-account-rules",
     "https://pacefutures.com/rules?article=standard-150k-account-rules"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 99,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 60,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 600,
      "minDays": 1,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "dll": 600,
       "consistency": 35,
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1000,
       "lifetimeCap": 3000,
       "winningDayMin": 100,
       "rules": "5 winning days of at least $100 each. 35% consistency limit. Hold a funded balance of at least $26,500. Request at least $250 before the split. Take 50% of eligible profit, up to $1,000 each time, within what is left of the account's total. Total payouts of $3,000 before the split, then the account closes as completed. The split is applied after the cap. Up to 4 active funded accounts at this size. The daily loss limit rises to $1,000 for good after an end-of-day balance of $26,500, from the next session."
      }
     },
     {
      "size": 50000,
      "price": 145,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 95,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 1250,
      "minDays": 1,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "dll": 1250,
       "consistency": 35,
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 500,
       "payoutCap": 1000,
       "lifetimeCap": 4000,
       "winningDayMin": 150,
       "rules": "5 winning days of at least $150 each. 35% consistency limit. Hold a funded balance of at least $53,000. Request at least $500 before the split. Take 50% of eligible profit, up to $1,000 on payout 1 and $1,500 from payout 2, within what is left of the account's total. Total payouts of $4,000 before the split, then the account closes as completed. The split is applied after the cap. Up to 4 active funded accounts at this size. The daily loss limit rises to $2,000 for good after an end-of-day balance of $53,000, from the next session."
      }
     },
     {
      "size": 100000,
      "price": 255,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 155,
      "target": 6000,
      "dd": 3500,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 2500,
      "minDays": 1,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3500,
       "ddType": "eod",
       "dll": 2500,
       "consistency": 35,
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 1000,
       "payoutCap": 1250,
       "lifetimeCap": 5000,
       "winningDayMin": 200,
       "rules": "5 winning days of at least $200 each. 35% consistency limit. Hold a funded balance of at least $104,500. Request at least $1,000 before the split. Take 50% of eligible profit, up to $1,250 on payout 1, $1,750 on payout 2 and $2,000 from payout 3, within what is left of the account's total. Total payouts of $5,000 before the split, then the account closes as completed. The split is applied after the cap. Up to 4 active funded accounts at this size. The daily loss limit rises to $3,500 for good after an end-of-day balance of $106,000, from the next session."
      }
     },
     {
      "size": 150000,
      "price": 369,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 215,
      "target": 9000,
      "dd": 5000,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 3750,
      "minDays": 1,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 5000,
       "ddType": "eod",
       "dll": 3750,
       "consistency": 35,
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 1000,
       "payoutCap": 1500,
       "lifetimeCap": 6000,
       "winningDayMin": 250,
       "rules": "5 winning days of at least $250 each. 35% consistency limit. Hold a funded balance of at least $156,500. Request at least $1,000 before the split. Take 50% of eligible profit, up to $1,500 on payout 1, $2,000 on payout 2 and $2,500 from payout 3, within what is left of the account's total. Total payouts of $6,000 before the split, then the account closes as completed. The split is applied after the cap. Up to 3 active funded accounts at this size. The daily loss limit rises to $5,000 for good after an end-of-day balance of $159,000, from the next session."
      }
     }
    ]
   },
   {
    "id": "pace-flex-c40",
    "checked": "2026-12-29",
    "name": "FLEX C40",
    "type": "eval",
    "notes": "The evaluation has no daily loss limit, and your best day can be at most 40% of net profit (losing days count). Funded accounts follow the 5-Day path.",
    "sources": [
     "https://pacefutures.com/rules?article=flex-c40-25k-account-rules",
     "https://pacefutures.com/rules?article=flex-c40-50k-account-rules",
     "https://pacefutures.com/rules?article=flex-c40-100k-account-rules",
     "https://pacefutures.com/rules?article=flex-c40-150k-account-rules"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 109,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 75,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1000,
       "lifetimeCap": 3000,
       "winningDayMin": 100,
       "rules": "5-Day funded: 5 winning days of at least $100 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,000 each time, within what is left of the account's total. Total payouts of $3,000 before the split, then the account closes as completed. No buffer. Contract size starts at 1 mini or 10 micros, then a maximum of 2 minis or 20 micros from $1,500 end-of-day profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     },
     {
      "size": 50000,
      "price": 165,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 109,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1000,
       "lifetimeCap": 3500,
       "winningDayMin": 150,
       "rules": "5-Day funded: 5 winning days of at least $150 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,000 on payout 1 and $1,250 from payout 2, within what is left of the account's total. Total payouts of $3,500 before the split, then the account closes as completed. No buffer. Contract size starts at 2 minis or 20 micros, then 3 minis or 30 micros from $1,500 profit, then 4 minis or 40 micros from $2,000 profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     },
     {
      "size": 100000,
      "price": 265,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 169,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1250,
       "lifetimeCap": 4000,
       "winningDayMin": 200,
       "rules": "5-Day funded: 5 winning days of at least $200 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,250 on payouts 1 and 2 and $1,500 from payout 3, within what is left of the account's total. Total payouts of $4,000 before the split, then the account closes as completed. No buffer. Contract size starts at 3 minis or 30 micros, then 4 minis or 40 micros from $1,500 profit, then 5 minis or 50 micros from $2,000 profit, then 8 minis or 80 micros from $3,000 profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     },
     {
      "size": 150000,
      "price": 369,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 239,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1500,
       "lifetimeCap": 5000,
       "winningDayMin": 250,
       "rules": "5-Day funded: 5 winning days of at least $250 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,500 on payout 1 and $1,750 from payout 2, within what is left of the account's total. Total payouts of $5,000 before the split, then the account closes as completed. No buffer. Contract size starts at 3 minis or 30 micros, then 4 minis or 40 micros from $1,500 profit, then 5 minis or 50 micros from $2,000 profit, then 8 minis or 80 micros from $3,000 profit, then 12 minis or 120 micros from $4,500 profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     }
    ]
   },
   {
    "id": "pace-flex-c50",
    "checked": "2026-12-29",
    "name": "FLEX C50",
    "type": "eval",
    "notes": "The evaluation has no daily loss limit, and your best day can be at most 50% of net profit. Funded accounts follow the 5-Day path.",
    "sources": [
     "https://pacefutures.com/rules?article=flex-c50-25k-account-rules",
     "https://pacefutures.com/rules?article=flex-c50-50k-account-rules",
     "https://pacefutures.com/rules?article=flex-c50-100k-account-rules",
     "https://pacefutures.com/rules?article=flex-c50-150k-account-rules"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 135,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 90,
      "target": 1500,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1000,
       "lifetimeCap": 3000,
       "winningDayMin": 100,
       "rules": "5-Day funded: 5 winning days of at least $100 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,000 each time, within what is left of the account's total. Total payouts of $3,000 before the split, then the account closes as completed. No buffer. Contract size starts at 1 mini or 10 micros, then a maximum of 2 minis or 20 micros from $1,500 end-of-day profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     },
     {
      "size": 50000,
      "price": 205,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 135,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1000,
       "lifetimeCap": 3500,
       "winningDayMin": 150,
       "rules": "5-Day funded: 5 winning days of at least $150 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,000 on payout 1 and $1,250 from payout 2, within what is left of the account's total. Total payouts of $3,500 before the split, then the account closes as completed. No buffer. Contract size starts at 2 minis or 20 micros, then 3 minis or 30 micros from $1,500 profit, then 4 minis or 40 micros from $2,000 profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     },
     {
      "size": 100000,
      "price": 329,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 209,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1250,
       "lifetimeCap": 4000,
       "winningDayMin": 200,
       "rules": "5-Day funded: 5 winning days of at least $200 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,250 on payouts 1 and 2 and $1,500 from payout 3, within what is left of the account's total. Total payouts of $4,000 before the split, then the account closes as completed. No buffer. Contract size starts at 3 minis or 30 micros, then 4 minis or 40 micros from $1,500 profit, then 5 minis or 50 micros from $2,000 profit, then 8 minis or 80 micros from $3,000 profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     },
     {
      "size": 150000,
      "price": 459,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 299,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "Not stated",
      "consistency": 50,
      "minDays": 2,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 250,
       "payoutCap": 1500,
       "lifetimeCap": 5000,
       "winningDayMin": 250,
       "rules": "5-Day funded: 5 winning days of at least $250 each. Request at least $250 before the split. Take 50% of eligible profit, up to $1,500 on payout 1 and $1,750 from payout 2, within what is left of the account's total. Total payouts of $5,000 before the split, then the account closes as completed. No buffer. Contract size starts at 3 minis or 30 micros, then 4 minis or 40 micros from $1,500 profit, then 5 minis or 50 micros from $2,000 profit, then 8 minis or 80 micros from $3,000 profit, then 12 minis or 120 micros from $4,500 profit. The firm doesn't state a funded daily loss or consistency limit."
      }
     }
    ]
   },
   {
    "id": "pace-flex-daily",
    "checked": "2026-12-29",
    "name": "FLEX Daily",
    "type": "eval",
    "notes": "Price and reset not shown anywhere on the site; FAQ program list omits FLEX Daily, so it may not be on sale. A funded daily loss limit is not separately stated.",
    "sources": [
     "https://pacefutures.com/rules?article=flex-c40-daily-payouts",
     "https://pacefutures.com/faq"
    ],
    "sizes": [
     {
      "size": 25000,
      "billing": "one-time",
      "activationFee": 0,
      "target": 1250,
      "dd": 1000,
      "ddType": "eod",
      "lock": "EOD trailing, stops trailing at starting balance + $100",
      "dll": 600,
      "consistency": 40,
      "minDays": 0,
      "maxContracts": "2 minis / 20 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "consistency": 40,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "payoutCap": 750,
       "lifetimeCap": 3000,
       "rules": "Payouts on any day your balance is above the $26,100 buffer. Minimum payout $500. Up to $750 per payout. $3,000 in total payouts. Best day at most 40% of profit since last payout. No minimum days. Contract size starts at 1 mini or 10 micros, then 2 minis or 20 micros from $1,100 profit."
      }
     },
     {
      "size": 50000,
      "billing": "one-time",
      "activationFee": 0,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "EOD trailing, stops trailing at starting balance + $100",
      "dll": 1200,
      "consistency": 40,
      "minDays": 0,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "consistency": 40,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "payoutCap": 1500,
       "lifetimeCap": 6000,
       "rules": "Payouts on any day your balance is above the $52,100 buffer. Minimum payout $500. Up to $1,500 per payout. $6,000 in total payouts. Best day at most 40% of profit since last payout. No minimum days. Contract size starts at 1 mini or 10 micros, then 2 minis or 20 micros from $1,050 profit, then 4 minis or 40 micros from $2,100 profit."
      }
     },
     {
      "size": 100000,
      "billing": "one-time",
      "activationFee": 0,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "EOD trailing, stops trailing at starting balance + $100",
      "dll": 1800,
      "consistency": 40,
      "minDays": 0,
      "maxContracts": "6 minis / 60 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "consistency": 40,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "payoutCap": 1500,
       "lifetimeCap": 6000,
       "rules": "Payouts on any day your balance is above the $103,100 buffer. Minimum payout $500. Up to $1,500 per payout. $6,000 in total payouts. Best day at most 40% of profit since last payout. No minimum days. Contract size starts at 1 mini or 10 micros, then 3 minis or 30 micros from $1,550 profit, then 6 minis or 60 micros from $3,100 profit."
      }
     },
     {
      "size": 150000,
      "billing": "one-time",
      "activationFee": 0,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "EOD trailing, stops trailing at starting balance + $100",
      "dll": 2700,
      "consistency": 40,
      "minDays": 0,
      "maxContracts": "10 minis / 100 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "consistency": 40,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "payoutCap": 1950,
       "lifetimeCap": 7800,
       "rules": "Payouts on any day your balance is above the $154,600 buffer. Minimum payout $500. Up to $1,950 per payout. $7,800 in total payouts. Best day at most 40% of profit since last payout. No minimum days. Contract size starts at 1 mini or 10 micros, then 5 minis or 50 micros from $2,300 profit, then 10 minis or 100 micros from $4,600 profit."
      }
     }
    ]
   },
   {
    "id": "pace-instant",
    "checked": "2026-12-29",
    "name": "Instant (Direct Funded)",
    "type": "instant",
    "notes": "No evaluation and no resets. Hitting the daily loss limit ends the account.",
    "sources": [
     "https://pacefutures.com/rules?article=instant-25k-account-rules",
     "https://pacefutures.com/rules?article=instant-50k-account-rules",
     "https://pacefutures.com/rules?article=instant-100k-account-rules",
     "https://pacefutures.com/rules?article=instant-150k-account-rules"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 345,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 600,
      "consistency": 20,
      "maxContracts": "1 mini / 10 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "dll": 600,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 1000,
       "lifetimeCap": 3000,
       "rules": "$2,000 of new profit before every payout. Consistency limit of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Request at least $1,000 before the split. Take 50% of eligible profit, up to $1,000 each time, within what is left of the account's total. Total payouts of $3,000 before the split, then the account closes as completed. A buffer is required, but the firm doesn't state how much."
      }
     },
     {
      "size": 50000,
      "price": 492,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 2000,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 1250,
      "consistency": 20,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "dll": 1250,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 1000,
       "lifetimeCap": 3000,
       "rules": "$3,000 of new profit before payout 1, then $2,000 before each later payout. Consistency limit of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Request at least $1,000 before the split. Take 50% of eligible profit, up to $1,000 each time, within what is left of the account's total. Total payouts of $3,000 before the split, then the account closes as completed. A buffer is required, but the firm doesn't state how much. The daily loss limit rises to $2,000 for good after an end-of-day balance of $53,000, from the next session."
      }
     },
     {
      "size": 100000,
      "price": 660,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 4000,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 2500,
      "consistency": 20,
      "maxContracts": "8 minis / 80 micros",
      "funded": {
       "dd": 4000,
       "ddType": "eod",
       "dll": 2500,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 1250,
       "lifetimeCap": 4000,
       "rules": "$6,000 of new profit before payout 1, then $3,500 before each later payout. Consistency limit of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Request at least $1,000 before the split. Take 50% of eligible profit, up to $1,250 on payouts 1 and 2 and $1,500 from payout 3, within what is left of the account's total. Total payouts of $4,000 before the split, then the account closes as completed. A buffer is required, but the firm doesn't state how much. The daily loss limit rises to $4,000 for good after an end-of-day balance of $106,000, from the next session."
      }
     },
     {
      "size": 150000,
      "price": 796,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 5250,
      "ddType": "eod",
      "lock": "Not stated",
      "dll": 3000,
      "consistency": 20,
      "maxContracts": "12 minis / 120 micros",
      "funded": {
       "dd": 5250,
       "ddType": "eod",
       "dll": 3000,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 1000,
       "payoutCap": 1500,
       "lifetimeCap": 5000,
       "rules": "$9,000 of new profit before payout 1, then $4,500 before each later payout. Consistency limit of 20% on payout 1, 25% on payout 2 and 30% from payout 3. Request at least $1,000 before the split. Take 50% of eligible profit, up to $1,500 on payout 1 and $1,750 from payout 2, within what is left of the account's total. Total payouts of $5,000 before the split, then the account closes as completed. A buffer is required, but the firm doesn't state how much. The daily loss limit rises to $5,250 for good after an end-of-day balance of $159,000, from the next session."
      }
     }
    ]
   },
   {
    id:"pace-discipline",name:"Discipline Challenge",type:"eval",checked:"2026-12-29",
    notes:"At least 14 qualified days, an overall score of 95 or higher and no ending breach. No profit target or evaluation daily loss limit. Verify qualification with Pace.",
    sources:["discipline-evaluation-rules","discipline-qualified-days-score","discipline-funded-payouts"].map(article=>"https://pacefutures.com/rules?article="+article),
    sizes:[{size:50000,price:199,billing:"one-time",activationFee:0,dd:2000,ddType:"eod",lockFloor:50000,
      funded:{start:50000,reviewPayout:true,payoutCap:1000,lifetimeCap:3000,
        rules:"14 new qualified days, a cycle score of 95+ and positive eligible profit. 50% share up to $1,000 per cycle and $3,000 lifetime. Confirm the funded risk profile with Pace."}}]
   },
   {
    "id": "pace-labs-drop-001",
    "name": "Labs Drop 001",
    "checked": "2026-12-29",
    "type": "eval",
    "notes": "One-time fee, micros only, no resets. Pass by closing flat above the target. No minimum days or consistency limit in the evaluation. Drops can sell out or end.",
    "sources": [
     "https://pacefutures.com/rules?article=pace-labs-drop-001",
     "https://pacefutures.com/labs"
    ],
    "sizes": [
     {
      "size": 10000,
      "price": 199,
      "billing": "one-time",
      "activationFee": 0,
      "target": 1000,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Never locks in evaluation or once funded. It keeps following your highest end-of-day balance.",
      "dll": 600,
      "maxContracts": "4 micros",
      "funded": {
       "start": 10000,
       "dd": 1000,
       "ddType": "eod",
       "neverLocks": true,
       "dll": 600,
       "split": "35% to 100%",
       "reviewPayout": true,
       "rules": "No profit target and no minimum days once funded. No payout cap and no minimum request. One open request at a time, paid the same day. Your share grows with total profit: 35% from $0, 50% from $1,000, 75% from $2,000 and 100% from $5,000. The firm doesn't say how the shares combine across those steps. The drawdown never locks. A payout that takes the balance down to the drawdown floor closes the account. ID and tax checks and a payout method are needed before the first payout. Contract size starts at 1 micro, then 2 micros from $200 profit, 3 micros from $500 and 4 micros from $1,000."
      }
     }
    ]
   },
   {
    "id": "pace-labs-drop-002",
    "name": "Labs Drop 002 (coming soon)",
    "checked": "2026-12-29",
    "type": "eval",
    "notes": "Not on sale when checked: Pace's Labs page says coming soon, with terms to be announced. These figures come from its help article and could change. One-time fee, micros only, no resets. Pass by closing flat above the target. No minimum days or consistency limit in the evaluation. Drops can sell out or end.",
    "sources": [
     "https://pacefutures.com/rules?article=pace-labs-drop-002",
     "https://pacefutures.com/labs"
    ],
    "sizes": [
     {
      "size": 25000,
      "price": 299,
      "billing": "one-time",
      "activationFee": 0,
      "target": 2500,
      "dd": 2500,
      "ddType": "eod",
      "lock": "Never locks in evaluation or once funded. It keeps following your highest end-of-day balance.",
      "dll": 1500,
      "maxContracts": "10 micros",
      "funded": {
       "start": 25000,
       "dd": 2500,
       "ddType": "eod",
       "neverLocks": true,
       "dll": 1500,
       "split": "35% to 100%",
       "reviewPayout": true,
       "rules": "No profit target and no minimum days once funded. No payout cap and no minimum request. One open request at a time, paid the same day. Your share grows with total profit: 35% from $0, 50% from $2,500, 75% from $5,000 and 100% from $12,500. The firm doesn't say how the shares combine across those steps. The drawdown never locks. A payout that takes the balance down to the drawdown floor closes the account. ID and tax checks and a payout method are needed before the first payout. Contract size starts at 2 micros, then 5 micros from $500 profit, 7 micros from $1,250 and 10 micros from $2,500."
      }
     }
    ]
   }
  ]
 },
 {
  "id": "lucid",
  "name": "Lucid Trading",
  "site": "https://lucidtrading.com",
  "plans": [
   {
    "id": "lucid-flex",
    "name": "LucidFlex",
    "type": "eval",
    "notes": "Funded scaling (EOD-updated): 25K 1->2 minis at $1k profit; 50K 2/3/4 at $0/$1k/$2k; 100K 3/4/5/6 at $0/$1k/$2k/$3k; 150K 4/5/6/8/10 at $0/$1k/$2k/$3k/$4.5k. No scaling in eval. Options DLL on/off and 40%/50% consistency fixed at purchase. Lucid's own article gives eval consistency as 40% standard, 50% as an add-on.",
    "sources": [
     "https://support.lucidtrading.com/en/articles/12945790-lucidflex-evaluation-account",
     "https://support.lucidtrading.com/en/articles/12945795-lucidflex-funded-account",
     "https://support.lucidtrading.com/en/articles/12945796",
     "https://support.lucidtrading.com/en/articles/12945815-lucidflex-drawdown"
    ],
    "sizes": [
     {
      "size": 25000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 68,
      "target": 1250,
      "dd": 1000,
      "ddType": "eod",
      "lock": "EOD trailing; stops at Initial Trail Balance $26,100 (locks at $25,100); after a payout request MLL moves to $25,100.",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "2 minis / 20 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 500,
       "payoutCap": 1000,
       "maxPayouts": 5,
       "winningDayMin": 100,
       "rules": "5 trading days of at least $100 profit each per cycle (resets after payout) and positive net profit for cycle. Minimum request $500. Max 50% of profit up to $1,000 per request (does not increase). No buffer. No funded consistency. Max 5 payouts then moves live. Scaling plan in funded (see notes)."
      }
     },
     {
      "size": 50000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 123,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "EOD trailing; stops at Initial Trail Balance $52,100 (locks at $50,100); after a payout request MLL moves to $50,100.",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 500,
       "payoutCap": 2000,
       "maxPayouts": 5,
       "winningDayMin": 150,
       "rules": "5 trading days of at least $150 profit each per cycle (resets after payout) and positive net profit for cycle. Minimum request $500. Max 50% of profit up to $2,000 per request (does not increase). No buffer. No funded consistency. Max 5 payouts then moves live. Scaling plan in funded (see notes)."
      }
     },
     {
      "size": 100000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 195,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "EOD trailing; stops at Initial Trail Balance $103,100 (locks at $100,100); after a payout request MLL moves to $100,100.",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "6 minis / 60 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 500,
       "payoutCap": 2500,
       "maxPayouts": 5,
       "winningDayMin": 200,
       "rules": "5 trading days of at least $200 profit each per cycle (resets after payout) and positive net profit for cycle. Minimum request $500. Max 50% of profit up to $2,500 per request (does not increase). No buffer. No funded consistency. Max 5 payouts then moves live. Scaling plan in funded (see notes)."
      }
     },
     {
      "size": 150000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 265,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "EOD trailing; stops at Initial Trail Balance $154,600 (locks at $150,100); after a payout request MLL moves to $150,100.",
      "consistency": 40,
      "minDays": 3,
      "maxContracts": "10 minis / 100 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "split": "90/10",
       "payoutMinDays": 5,
       "minPayout": 500,
       "payoutCap": 3000,
       "maxPayouts": 5,
       "winningDayMin": 250,
       "rules": "5 trading days of at least $250 profit each per cycle (resets after payout) and positive net profit for cycle. Minimum request $500. Max 50% of profit up to $3,000 per request (does not increase). No buffer. No funded consistency. Max 5 payouts then moves live. Scaling plan in funded (see notes)."
      }
     }
    ]
   },
   {
    "id": "lucid-pro",
    "name": "LucidPro",
    "type": "eval",
    "notes": "Eval can pass in 1 day; Lucid's article states no eval consistency rule. Eval DLL table: 25K none, 50K $1,200, 100K $1,800, 150K $2,700 (applies when DLL on).",
    "sources": [
     "https://support.lucidtrading.com/en/articles/12890029-lucidpro-evaluation-account",
     "https://support.lucidtrading.com/en/articles/12890069-lucidpro-funded-account",
     "https://support.lucidtrading.com/en/articles/12890092-lucidpro-payouts",
     "https://support.lucidtrading.com/en/articles/12890136-lucidpro-drawdown"
    ],
    "sizes": [
     {
      "size": 25000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 96,
      "target": 1250,
      "dd": 1000,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $25,100 once balance passes $26,100.",
      "minDays": 1,
      "maxContracts": "2 minis / 20 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "dll": 600,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 1000,
       "rules": "Buffer $26,100 (starting max loss + $100; payouts can't come from it). Minimum profit goal $250 per cycle. Best day at most 40% of cycle profit. Minimum request $500. Up to $1,000 on payout 1, then $1,500 from payout 2. Request any day once eligible. Goal/consistency/buffer reset after each payout. Optional daily loss limit: fixed $600 or scaling (60% of peak end-of-day balance). No scaling plan (full size immediately). Live after Payout 5 (per New Live Structure). Accounts bought/reset before 2025-11-28 keep 100% of first $10k."
      }
     },
     {
      "size": 50000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 156,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $50,100 once balance passes $52,100.",
      "dll": 1200,
      "minDays": 1,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "dll": 1200,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 2000,
       "rules": "Buffer $52,100 (starting max loss + $100; payouts can't come from it). Minimum profit goal $500 per cycle. Best day at most 40% of cycle profit. Minimum request $500. Up to $2,000 on payout 1, then $2,500 from payout 2. Request any day once eligible. Goal/consistency/buffer reset after each payout. Optional daily loss limit: fixed $1,200 or scaling (60% of peak end-of-day balance). No scaling plan (full size immediately). Live after Payout 5 (per New Live Structure). Accounts bought/reset before 2025-11-28 keep 100% of first $10k."
      }
     },
     {
      "size": 100000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 225,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $100,100 once balance passes $103,100.",
      "dll": 1800,
      "minDays": 1,
      "maxContracts": "6 minis / 60 micros",
      "funded": {
       "dd": 3000,
       "ddType": "eod",
       "dll": 1800,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 2500,
       "rules": "Buffer $103,100 (starting max loss + $100; payouts can't come from it). Minimum profit goal $750 per cycle. Best day at most 40% of cycle profit. Minimum request $500. Up to $2,500 on payout 1, then $3,000 from payout 2. Request any day once eligible. Goal/consistency/buffer reset after each payout. Optional daily loss limit: fixed $1,800 or scaling (60% of peak end-of-day balance). No scaling plan (full size immediately). Live after Payout 5 (per New Live Structure). Accounts bought/reset before 2025-11-28 keep 100% of first $10k."
      }
     },
     {
      "size": 150000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 300,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $150,100 once balance passes $154,600.",
      "dll": 2700,
      "minDays": 1,
      "maxContracts": "10 minis / 100 micros",
      "funded": {
       "dd": 4500,
       "ddType": "eod",
       "dll": 2700,
       "consistency": 40,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 3000,
       "rules": "Buffer $154,600 (starting max loss + $100; payouts can't come from it). Minimum profit goal $1,000 per cycle. Best day at most 40% of cycle profit. Minimum request $500. Up to $3,000 on payout 1, then $3,500 from payout 2. Request any day once eligible. Goal/consistency/buffer reset after each payout. Optional daily loss limit: fixed $2,700 or scaling (60% of peak end-of-day balance). No scaling plan (full size immediately). Live after Payout 5 (per New Live Structure). Accounts bought/reset before 2025-11-28 keep 100% of first $10k."
      }
     }
    ]
   },
   {
    "id": "lucid-daily",
    "name": "LucidDaily",
    "type": "eval",
    "notes": "Funded drawdown type: Lucid's funded article lists 'Intraday / EOD'; check the dashboard for which applies. Min days not stated (50% consistency 'can pass in two days').",
    "sources": [
     "https://support.lucidtrading.com/en/articles/15996664-luciddaily-evaluation",
     "https://support.lucidtrading.com/en/articles/15997244-luciddaily-funded-account",
     "https://support.lucidtrading.com/en/articles/15997266-luciddaily-payouts",
     "https://support.lucidtrading.com/en/articles/16085900-luciddaily-daily-loss-limit"
    ],
    "sizes": [
     {
      "size": 25000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 80,
      "target": 1250,
      "dd": 1000,
      "ddType": "eod",
      "lock": "Drawdown type chosen at checkout (intraday cheaper or EOD); lock not stated in captured articles.",
      "consistency": 50,
      "maxContracts": "2 minis / 20 micros",
      "funded": {
       "dd": 1000,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "rules": "Buffer $26,100 (starting max loss + $100). Payout any day once above buffer and net profit since last payout positive. Minimum $500. Take any profit above the buffer, with no cap per request. Reaching max daily sim profit $6,000 moves account live automatically. No funded consistency."
      }
     },
     {
      "size": 50000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 115,
      "target": 3000,
      "dd": 2000,
      "ddType": "eod",
      "lock": "Drawdown type chosen at checkout (intraday cheaper or EOD); lock not stated in captured articles.",
      "consistency": 50,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "rules": "Buffer $52,100 (starting max loss + $100). Payout any day once above buffer and net profit since last payout positive. Minimum $500. Take any profit above the buffer, with no cap per request. Reaching max daily sim profit $8,000 moves account live automatically. No funded consistency."
      }
     },
     {
      "size": 100000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 180,
      "target": 6000,
      "dd": 3000,
      "ddType": "eod",
      "lock": "Drawdown type chosen at checkout (intraday cheaper or EOD); lock not stated in captured articles.",
      "consistency": 50,
      "maxContracts": "6 minis / 60 micros",
      "funded": {
       "dd": 3000,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "rules": "Buffer $103,100 (starting max loss + $100). Payout any day once above buffer and net profit since last payout positive. Minimum $500. Take any profit above the buffer, with no cap per request. Reaching max daily sim profit $10,000 moves account live automatically. No funded consistency."
      }
     },
     {
      "size": 150000,
      "billing": "one-time",
      "activationFee": 0,
      "resetFee": 250,
      "target": 9000,
      "dd": 4500,
      "ddType": "eod",
      "lock": "Drawdown type chosen at checkout (intraday cheaper or EOD); lock not stated in captured articles.",
      "consistency": 50,
      "maxContracts": "10 minis / 100 micros",
      "funded": {
       "dd": 4500,
       "split": "90/10",
       "payoutMinDays": 0,
       "minPayout": 500,
       "rules": "Buffer $154,600 (starting max loss + $100). Payout any day once above buffer and net profit since last payout positive. Minimum $500. Take any profit above the buffer, with no cap per request. Reaching max daily sim profit $12,000 moves account live automatically. No funded consistency."
      }
     }
    ]
   },
   {
    "id": "lucid-direct",
    "name": "LucidDirect",
    "type": "instant",
    "notes": "Straight to funded, trading 5-15 min after purchase. 25K has no DLL.",
    "sources": [
     "https://support.lucidtrading.com/en/articles/12890148-luciddirect-funded-account",
     "https://support.lucidtrading.com/en/articles/12890164-luciddirect-payout-objectives",
     "https://support.lucidtrading.com/en/articles/12890192-luciddirect-drawdown",
     "https://support.lucidtrading.com/en/articles/16558826-new-live-structure"
    ],
    "sizes": [
     {
      "size": 25000,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 1000,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $25,100 once balance passes $26,100.",
      "consistency": 20,
      "maxContracts": "2 minis / 20 micros",
      "funded": {
       "dd": 1000,
       "ddType": "eod",
       "consistency": 20,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 1000,
       "maxPayouts": 5,
       "rules": "Profit goal $1,500 for payout 1, then $1,250 from payout 2, resets to $0 after each payout. Best day at most 20% of cycle profit. Minimum request $500. Up to $1,000 on payouts 1 to 5. Live after Payout 5. Daily loss limit fixed or scaling (60% of peak end-of-day) where offered."
      }
     },
     {
      "size": 50000,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 2000,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $50,100 once balance passes $52,100.",
      "dll": 1200,
      "consistency": 20,
      "maxContracts": "4 minis / 40 micros",
      "funded": {
       "dd": 2000,
       "ddType": "eod",
       "dll": 1200,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 2000,
       "maxPayouts": 5,
       "rules": "Profit goal $3,000 for payout 1, then $2,500 from payout 2, resets to $0 after each payout. Best day at most 20% of cycle profit. Minimum request $500. Up to $2,000 on payouts 1 to 3, then $2,500 on payouts 4 and 5. Live after Payout 5. Daily loss limit fixed or scaling (60% of peak end-of-day) where offered."
      }
     },
     {
      "size": 100000,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 3500,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $100,100 once balance passes $103,600.",
      "dll": 2100,
      "consistency": 20,
      "maxContracts": "6 minis / 60 micros",
      "funded": {
       "dd": 3500,
       "ddType": "eod",
       "dll": 2100,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 2500,
       "maxPayouts": 5,
       "rules": "Profit goal $6,000 for payout 1, then $3,500 from payout 2, resets to $0 after each payout. Best day at most 20% of cycle profit. Minimum request $500. Up to $2,500 on payouts 1 to 3, then $3,000 on payouts 4 and 5. Live after Payout 5. Daily loss limit fixed or scaling (60% of peak end-of-day) where offered."
      }
     },
     {
      "size": 150000,
      "billing": "one-time",
      "activationFee": 0,
      "dd": 5000,
      "ddType": "eod",
      "lock": "EOD trailing; locks at $150,100 once balance passes $155,100.",
      "dll": 3000,
      "consistency": 20,
      "maxContracts": "10 minis / 100 micros",
      "funded": {
       "dd": 5000,
       "ddType": "eod",
       "dll": 3000,
       "consistency": 20,
       "split": "90/10",
       "minPayout": 500,
       "payoutCap": 3000,
       "maxPayouts": 5,
       "rules": "Profit goal $9,000 for payout 1, then $4,500 from payout 2, resets to $0 after each payout. Best day at most 20% of cycle profit. Minimum request $500. Up to $3,000 on payouts 1 to 3, then $3,500 on payouts 4 and 5. Live after Payout 5. Daily loss limit fixed or scaling (60% of peak end-of-day) where offered."
      }
     }
    ]
   }
  ]
 },
 {
  id:"fundednext-futures",name:"FundedNext Futures",site:"https://helpfutures.fundednext.com",
  plans:[{
    id:"fundednext-futures-rapid-pro",name:"Rapid Pro",type:"eval",checked:"2026-12-29",
    notes:"One evaluation phase. Enter any optional daily loss limit from your purchase. Verify scaling, micro-scalping and session conditions with the firm.",
    sources:["https://helpfutures.fundednext.com/en/articles/18568699-fundednext-futures-rapid-pro"],
    sizes:[[25000,1500,1000,2,600,850],[50000,3000,2000,4,1000,1250],[100000,5000,2500,6,2000,2500]]
      .map(([size,target,dd,mini,cap,later])=>({
        size,target,dd,ddType:"eod",lockFloor:size+100,maxContracts:mini+" minis / "+10*mini+" micros",
        funded:{dd,ddType:"eod",lockFloor:size+100,lockOnPayout:true,reviewPayout:true,
          consistency:40,minPayout:250,payoutCap:cap,maxPayouts:5,split:"90/10",
          rules:"At least $500 cycle profit and 40% consistency. Three-day reward interval. Gross cap $"+cap+" for withdrawals 1–3 and $"+later+" for 4–5. Verify firm eligibility before requesting."}
      }))
  }]
 },
 ...EVALUATIONS,
];
