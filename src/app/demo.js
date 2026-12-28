// Demo mode: the classic demo trades, spread over a few made-up prop accounts so every screen has something to show.
import { newAccount, rulesFromPreset, uid } from "./model.js";
import { sample, featured, sampleRules } from "./sample.js";
import { SIGNALS } from "../constants.js";

export function demoSeed(trades) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  // Enough accounts to show how the app reads with many: three firms, evaluations and funded, a few twins.
  const spec = [
    ["TFY-SEL-50K-01", "tradeify", "Tradeify", "tradeify-select-40", "Select", 50000, "funded", 174, { pinned: true }],
    ["TFY-SEL-50K-04", "tradeify", "Tradeify", "tradeify-select-40", "Select", 50000, "funded", 174],
    ["TFY-SEL-100K-05", "tradeify", "Tradeify", "tradeify-select-40", "Select", 100000, "eval", 249],
    ["PACE-STD-50K-02", "pace", "Pace Futures", "pace-standard", "Standard", 50000, "eval", 145, { pinned: true }],
    ["PACE-STD-100K-06", "pace", "Pace Futures", "pace-standard", "Standard", 100000, "eval", 215],
    ["LUCID-FLEX-50K-07", "lucid", "Lucid Trading", "lucid-flex", "LucidFlex", 50000, "funded", 130, { pinned: true }],
    ["LUCID-FLEX-25K-01", "lucid", "Lucid Trading", "lucid-flex", "LucidFlex", 25000, "breached", 98],
  ];
  const traded = spec.map((x) => x[0]);
  const locs = ["Home", "Home", "Home", "Camp", "Cafe"];
  const out = trades.map((t) => {
    const c = { ...t };
    if (c.account === "Prop") c.account = traded[Math.floor(rand() * traded.length)];
    c.location = locs[Math.floor(rand() * locs.length)];
    c.gamble = rand() < 0.08 ? "1" : "";
    // Most trades say what triggered them; some carry two signals, a few none.
    const r = rand();
    if (r < 0.85) {
      const a = SIGNALS[Math.floor(rand() * SIGNALS.length)];
      const b = r < 0.3 ? SIGNALS[Math.floor(rand() * SIGNALS.length)] : a;
      c.signals = [...new Set([a, b])].join(" | ");
    }
    return c;
  });
  // A few trades copied to two more accounts, the way a trade copier does it.
  const copyTo = ["TFY-SEL-50K-04", "LUCID-FLEX-50K-07"];
  const copied = out.filter((t) => t.account === "TFY-SEL-50K-01" && t.entryTime).slice(-6);
  for (const t of copied) for (const label of copyTo) out.push({ ...t, id: t.id + "-" + label.slice(-2), account: label, netPnl: Math.round((t.netPnl || 0) * (0.9 + rand() * 0.2) * 100) / 100 });
  const dates = (label) => out.filter((t) => t.account === label).map((t) => t.date).sort();
  const first = (l) => dates(l)[0] || "2026-05-01";
  const accounts = spec.map(([label, firm, firmName, plan, planName, size, status, cost, extra = {}]) =>
    newAccount({
      label, firm, firmName, plan, planName, size, status, cost,
      rules: rulesFromPreset(firm, plan, size),
      purchasedAt: first(label),
      activatedAt: first(label),
      ...(status === "funded" ? { passedAt: first(label), fundedAt: first(label) } : {}),
      ...(status === "breached" ? { breachedAt: dates(label).at(-1) || "" } : {}),
      ...extra,
    }),
  );
  const [tfy, tfy2] = accounts;
  // Fresh evaluations with no trades yet.
  const fresh = [
    ["TFY-GG-25K-03", "tradeify", "Tradeify", "tradeify-growth-gauntlet", "Growth Gauntlet", 25000, "pending", 62],
    ["LUCID-FLEX-50K-08", "lucid", "Lucid Trading", "lucid-flex", "LucidFlex", 50000, "eval", 130],
    ["PACE-STD-25K-09", "pace", "Pace Futures", "pace-standard", "Standard", 25000, "eval", 99],
  ].map(([label, firm, firmName, plan, planName, size, status, cost]) => newAccount({ label, firm, firmName, plan, planName, size, status, cost, rules: rulesFromPreset(firm, plan, size), purchasedAt: "2026-12-01", activatedAt: status === "eval" ? "2026-12-02" : "" }));
  const live = newAccount({ label: "Live", firm: "personal", firmName: "Personal", nickname: "Personal live", size: 0, status: "live", purchasedAt: "2026-01-01" });
  accounts.push(...fresh, live, newAccount({ label: featured.account, size: sampleRules.start,
    status: "funded", purchasedAt: featured.date, fundedAt: featured.date, rules: { funded: sampleRules } }));
  out.push(...sample);
  const txn = (a, type, amount, date, extra = {}) => ({ id: uid("txn"), kind: "txn", accountId: a.id, type, amount, date, note: "", pending: false, ...extra });
  const txns = [
    ...accounts.filter((a) => a.cost).map((a) => txn(a, "Evaluation fee", a.cost, a.purchasedAt)),
    txn(tfy, "Payout", 1100, "2026-08-14"),
    txn(tfy, "Payout", 900, "2026-09-22"),
    txn(tfy2, "Payout", 650, "2026-11-18"),
    txn(tfy, "Payout", 750, "2026-10-20", { pending: true }),
  ];
  const settings = { id: "settings", kind: "settings", locations: ["Home", "Camp", "Cafe"], defaultLocation: "Home", migratedAt: "demo", signalMin: 20 };
  // One account with its own icon, to show that each account can have its own.
  const mark = { id: "logo_acc_" + tfy.id, kind: "logo", scope: "acc", key: tfy.id, image: "", glyph: "crown", color: "amber" };
  return { trades: out, records: [...accounts, ...txns, settings, mark] };
}
