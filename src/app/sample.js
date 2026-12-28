import { computeTrade, outcomeOf } from "../trade.js";

export const sampleRules = { start: 50000, dd: 2000, ddType: "static", minPayout: 500 };
export const sample = [
  ["09:36", "09:39", 21930, 21905, "Chased entry"],
  ["09:47", "09:50", 21918, 21898, "Chased entry"],
  ["10:06", "10:24", 21900, 21980, ""],
].map(([entryTime, exitTime, entry, exit, mistake], i) => {
  const t = {
    id: "session-" + i, date: "2026-12-28", account: "Summit 50K", dir: "Long",
    instrument: "MNQ", contract: "MNQH7", contracts: 2, commission: 4,
    entry, exit, entryTime, exitTime, stop: entry - 25, mistake,
    strat: mistake ? "Breakout" : "Pullback", adherence: mistake ? "broke" : "followed",
    emo: mistake ? "FOMO" : "Patient", lesson: mistake ? "Wait for the retest." : "Let the first pullback hold before buying.",
  };
  const stamp = time => t.date + "T" + time + ":00-06:00";
  const leg = price => [{ contracts: t.contracts, price }];
  const { net, gross } = computeTrade({ ...t, entryLegs: leg(entry), exitLegs: leg(exit) });
  return { ...t, entryAt: stamp(entryTime), exitAt: stamp(exitTime), netPnl: net, grossPnl: gross, outcome: outcomeOf(net) };
});
export const featured = sample.at(-1);
