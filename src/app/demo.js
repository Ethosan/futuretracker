// Demo mode: the classic demo trades, spread over a few made-up prop accounts so every screen has something to show.
import { newAccount, rulesFromPreset, uid } from "./model.js";

export function demoSeed(trades) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const labels = ["TFY-SEL-50K-01", "PACE-STD-50K-02", "LUCID-FLEX-25K-01"];
  const locs = ["Home", "Home", "Home", "Camp", "Cafe"];
  const out = trades.map((t) => {
    const c = { ...t };
    if (c.account === "Prop") c.account = labels[Math.floor(rand() * 3)];
    c.location = locs[Math.floor(rand() * locs.length)];
    c.gamble = rand() < 0.08 ? "1" : "";
    return c;
  });
  const dates = (label) => out.filter((t) => t.account === label).map((t) => t.date).sort();
  const first = (l) => dates(l)[0] || "2026-05-01";
  const mk = (label, firm, firmName, plan, planName, size, status, extra) =>
    newAccount({ label, firm, firmName, plan, planName, size, status, rules: rulesFromPreset(firm, plan, size), purchasedAt: first(label), activatedAt: first(label), ...extra });
  const tfy = mk("TFY-SEL-50K-01", "tradeify", "Tradeify", "tradeify-select-40", "Select", 50000, "funded", { cost: 174, fundedAt: first("TFY-SEL-50K-01"), passedAt: first("TFY-SEL-50K-01") });
  const pace = mk("PACE-STD-50K-02", "pace", "Pace Futures", "pace-standard", "Standard", 50000, "eval", { cost: 145 });
  const lucid = mk("LUCID-FLEX-25K-01", "lucid", "Lucid Trading", "lucid-flex", "LucidFlex", 25000, "breached", { cost: 98, breachedAt: dates("LUCID-FLEX-25K-01").at(-1) || "" });
  const pending = newAccount({ label: "TFY-GG-25K-03", firm: "tradeify", firmName: "Tradeify", plan: "tradeify-growth-gauntlet", planName: "Growth Gauntlet", size: 25000, status: "pending", cost: 62, rules: rulesFromPreset("tradeify", "tradeify-growth-gauntlet", 25000), purchasedAt: "2026-10-28" });
  const live = newAccount({ label: "Live", firm: "personal", firmName: "Personal", nickname: "Personal live", size: 0, status: "live", purchasedAt: "2026-01-01" });
  const accounts = [tfy, pace, lucid, pending, live];
  const txn = (a, type, amount, date, extra = {}) => ({ id: uid("txn"), kind: "txn", accountId: a.id, type, amount, date, note: "", pending: false, ...extra });
  const txns = [
    txn(tfy, "Evaluation fee", 174, tfy.purchasedAt),
    txn(pace, "Evaluation fee", 145, pace.purchasedAt),
    txn(lucid, "Evaluation fee", 98, lucid.purchasedAt),
    txn(pending, "Evaluation fee", 62, pending.purchasedAt),
    txn(tfy, "Payout", 1100, "2026-08-14"),
    txn(tfy, "Payout", 900, "2026-09-22"),
    txn(tfy, "Payout", 750, "2026-10-20", { pending: true }),
  ];
  const settings = { id: "settings", kind: "settings", locations: ["Home", "Camp", "Cafe"], defaultLocation: "Home", migratedAt: "demo" };
  return { trades: out, records: [...accounts, ...txns, settings] };
}
