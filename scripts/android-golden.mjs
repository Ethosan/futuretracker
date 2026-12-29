// Writes the Android rule engine's golden test file: random journals worked out by the website's own engine,
// so the Kotlin port (android/core) is checked against the same numbers. Also copies the plan library.
// Usage: npm run android:golden (test/android-golden.test.mjs fails when the files are out of date).
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIRM_PRESETS } from "../src/app/presets.js";
import { accountMetrics, rulesFromPreset, payoutProgress, ruleWarnings, cashSummary, payoutFigures, payoutPctFrom, splitShare } from "../src/app/model.js";
import { accountState, payoutPlan, accountTag, shortName } from "../src/app/status.js";
import { sessionDay, nySession, isTradingDay, addTradingDays, dayPlan, nyTime } from "../src/app/market.js";
import { widgetSnapshot } from "../src/app/widgets.js";
import { money } from "../src/app/ui.js";

export const PRESETS_FILE = new URL("../android/core/src/main/resources/presets.json", import.meta.url);
export const GOLDEN_FILE = new URL("../android/core/src/test/resources/golden.json", import.meta.url);

let seed;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (xs) => xs[Math.floor(rand() * xs.length)];
const day = (base, n) => {
  const d = new Date(base + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const hhmm = () => `${String(8 + Math.floor(rand() * 8)).padStart(2, "0")}:${String(Math.floor(rand() * 60)).padStart(2, "0")}`;

function journal(k) {
  const accounts = [];
  const trades = [];
  const txns = [];
  const n = 1 + Math.floor(rand() * 6);
  for (let i = 0; i < n; i++) {
    const custom = rand() < 0.15;
    const firm = pick(FIRM_PRESETS);
    const plan = pick(firm.plans);
    const size = pick(plan.sizes).size;
    const status = pick(["pending", "eval", "eval", "passed", "funded", "funded", "live", "breached"]);
    const start = day("2026-11-01", Math.floor(rand() * 30));
    const label = `${firm.id.toUpperCase().slice(0, 4)}-${size / 1000}K-${1000 + Math.floor(rand() * 9000)}`;
    const rules = custom
      ? { eval: { start: size, target: pick([null, 3000, 6000]), dd: pick([null, 2000, 2500]), ddType: pick(["eod", "intraday", "static"]), lockFloor: pick([null, size + 100]), dll: pick([null, 1000, 1250]), consistency: pick([null, 40, 50]), minDays: pick([null, 5]) },
          funded: { start: size, target: null, dd: pick([2000, 2500]), ddType: pick(["eod", "intraday"]), lockFloor: size + 100, dll: pick([null, 1000]), consistency: null, minDays: pick([null, 5, 8]), winningDayMin: pick([null, 100, 150]), minPayout: pick([null, 500, 1000]), payoutCap: pick([null, 2000]), split: pick(["", "90/10", "80/20"]) } }
      : rulesFromPreset(firm.id, plan.id, size);
    if (!custom && rand() < 0.2) delete rules.funded.payoutPct;
    const a = {
      id: `acc_${k}_${i}`, kind: "account", firm: custom ? "" : firm.id, firmName: custom ? pick(["Topstep", "Apex Trader", "My Firm"]) : firm.name,
      plan: custom ? "" : plan.id, planName: custom ? "" : plan.name, size, label, nickname: rand() < 0.15 ? "Main " + i : "",
      status, purchasedAt: start, activatedAt: status === "pending" ? "" : start, passedAt: "", fundedAt: "", liveAt: "", breachedAt: "", closedAt: "",
      resets: rand() < 0.1 ? [day(start, 5)] : [], rules,
      mark: rand() < 0.1 ? { glyph: pick(["crown", "star", "nope"]), color: pick(["amber", "rose", "nope"]) } : undefined,
    };
    if (status === "funded" || status === "live") a.fundedAt = day(start, 10);
    if (status === "live" && rand() < 0.5) a.liveAt = day(start, 20);
    accounts.push(a);
    const nt = Math.floor(rand() * 30);
    for (let t = 0; t < nt; t++) {
      const d = day("2026-11-01", Math.floor(rand() * 58));
      trades.push({ id: `t_${k}_${i}_${t}`, account: label, date: d, netPnl: Math.round((rand() - 0.42) * 1800 * 100) / 100, entryTime: hhmm(), exitTime: rand() < 0.7 ? hhmm() : "" });
    }
    if (a.fundedAt && rand() < 0.6) txns.push({ id: `p_${k}_${i}`, kind: "txn", accountId: a.id, type: "Payout", amount: pick([500, 900, 1500]), date: day(a.fundedAt, 8), pending: rand() < 0.2 });
    txns.push({ id: `f_${k}_${i}`, kind: "txn", accountId: a.id, type: pick(["Evaluation fee", "Reset fee", "Refund"]), amount: pick([99, 145, 249]), date: start, pending: false });
  }
  const logos = rand() < 0.3 ? [{ id: `logo_acc_${accounts[0].id}`, kind: "logo", glyph: "rocket", color: "coral" }] : [];
  return { accounts, trades, enriched: trades.filter(() => rand() < 0.9), txns, logos };
}

export function buildGolden() {
seed = 20261226;
// Dates are worded as if read in 2026, so the file stays valid in later years.
const thisYear = 2026;
const cases = [];
for (let k = 0; k < 90; k++) {
  const j = journal(k);
  const now = new Date(Date.parse("2026-12-20T00:00:00Z") + Math.floor(rand() * 12 * 86400) * 1000);
  const today = sessionDay(now);
  const per = j.accounts.map((a) => {
    const m = accountMetrics(a, j.trades, j.txns, today);
    const { daily, rules, history, guard, peak, projected, locked, ...rest } = m;
    return {
      id: a.id,
      m: { ...rest, hints: m.hints.map((h) => h.kind) },
      state: accountState(a, m),
      plan: payoutPlan(a, m, today, thisYear),
      warnings: ruleWarnings(a, m).map((w) => ({ kind: w.kind, level: w.level, text: w.text })),
      progress: payoutProgress(m),
      tag: accountTag(a),
      name: shortName(a),
    };
  });
  cases.push({ now: now.getTime(), today, journal: j, accounts: per, cash: cashSummary(j.txns), snapshot: widgetSnapshot(j, now, thisYear) });
}

const market = [];
for (let i = 0; i < 300; i++) {
  const at = new Date(Date.parse("2026-01-01T00:00:00Z") + Math.floor(rand() * 730 * 86400) * 1000);
  const d = at.toISOString().slice(0, 10);
  const s = nySession(at);
  const p = dayPlan(d);
  market.push({ at: at.getTime(), day: d, session: sessionDay(at), open: s.open, until: s.until.getTime(), trading: isTradingDay(d), plus3: addTradingDays(d, 3), plan: { name: p.name, stocks: p.stocks, futures: p.futures, stocksClose: p.stocksClose, futuresClose: p.futuresClose }, six: nyTime(d, 18 * 60).getTime() });
}

const words = {
  money: [0, 0.4, -0.4, 12, -12, 1234.5, -999.5, 999999, 1004999, 1005000, 12345678, -2500000].map((v) => [v, money(v), money(v, { sign: true })]),
  pct: ["up to 50% of total profit", "Up to 90 % of your net profit", "no limit", "", "up to 150% of profit"].map((t) => [t, payoutPctFrom(t)]),
  split: ["90/10", "80/20", "", "100", "abc", " 75 / 25"].map((t) => [t, splitShare(t)]),
  figures: [[{ payoutPct: 50, payoutCap: 2000, split: "90/10" }, 5000], [{}, 1234.4], [{ payoutCap: 1000 }, -50]].map(([r, v]) => [r, v, payoutFigures(r, v)]),
};

return { thisYear, cases, market, words };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // Match the Kotlin fixtures and the JS parity test on non-US development machines.
  const DateTime = Intl.DateTimeFormat;
  Intl.DateTimeFormat = function(locale, opts) { return new DateTime(locale ?? "en-US", opts); };
  for (const f of [PRESETS_FILE, GOLDEN_FILE]) mkdirSync(new URL(".", f), { recursive: true });
  writeFileSync(PRESETS_FILE, JSON.stringify(FIRM_PRESETS));
  const g = buildGolden();
  writeFileSync(GOLDEN_FILE, JSON.stringify(g));
  console.log(`golden.json: ${g.cases.length} journals, ${g.market.length} clock checks`);
}
