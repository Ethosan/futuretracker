import { apexTiers } from "./fundedTerms.js";
import { applyPace, paceTerms } from "./pace.js";
import { countsAsTrade } from "../trade.js";
import { applyPayoutTier, guardDefaults, equityHistory, ratio, assess } from "./guard.js";
import { PRESETS_CHECKED } from "./presets.js";
// Accounts, transactions and the prop firm rule engine. Pure functions, no DOM.
import { FIRM_PRESETS } from "./presets.js";
import { isoDate } from "../format.js";
import { tradingToday } from "./market.js";

export const STATUSES = [
  { id: "pending", label: "Not activated", short: "Pending", group: "Evaluations" },
  { id: "eval", label: "Evaluation", short: "Eval", group: "Evaluations" },
  { id: "passed", label: "Passed", short: "Passed", group: "Evaluations" },
  { id: "funded", label: "Funded", short: "Funded", group: "Funded" },
  { id: "live", label: "Live", short: "Live", group: "Live" },
  { id: "breached", label: "Breached", short: "Breached", group: "Closed" },
  { id: "closed", label: "Closed", short: "Closed", group: "Closed" },
];
export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
export const ACTIVE = new Set(["pending", "eval", "passed", "funded", "live"]);
export const TRADABLE = new Set(["eval", "funded", "live"]);

export const TXN_TYPES = [
  "Evaluation fee",
  "Reset fee",
  "Activation fee",
  "Subscription",
  "Data fee",
  "Payout",
  "Refund",
  "Other expense",
  "Other income",
];
export const INCOME = new Set(["Payout", "Refund", "Other income"]);
export const FUNDED_BY = ["Card", "PayPal", "Crypto", "Payout from another account", "Free / promo", "Other"];

export const PHASES = [
  { id: "eval", label: "Evaluation" },
  { id: "funded", label: "Funded" },
  { id: "live", label: "Live" },
  { id: "none", label: "No account" },
];

export const uid = (prefix) =>
  prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Record ids are what uid() makes; the cloud server takes the same characters. Anything else
// (quotes, angle brackets, spaces) didn't come from Floe and is left out of a restore.
export const RECORD_ID = /^[A-Za-z0-9_.:-]{1,128}$/;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const RESTORE_KINDS = new Set(["account", "txn", "settings"]);
const okId = (v) => typeof v === "string" && RECORD_ID.test(v);

// The records of a backup file worth restoring: accounts, payouts and settings with sound ids.
export function restorableRecords(data) {
  const records = Array.isArray(data?.records) ? data.records : [];
  return records.filter(
    (r) =>
      r && typeof r === "object" && !Array.isArray(r) && okId(r.id) && RESTORE_KINDS.has(r.kind) &&
      (r.accountId == null || okId(r.accountId)),
  );
}

export const firmById = (id) => FIRM_PRESETS.find((f) => f.id === id);
export const planById = (firmId, planId) => firmById(firmId)?.plans.find((p) => p.id === planId);

// The rules an account is bought under, copied from a preset so later preset changes never rewrite history.
export function rulesFromPreset(firmId, planId, size) {
  const plan = planById(firmId, planId);
  const s = plan?.sizes.find((x) => x.size === Number(size));
  if (!s) return { eval: blankRules(size), funded: blankRules(size) };
  const f = s.funded || {};
  // Most trailing drawdowns stop at start + $100. Plans whose notes say the evaluation never locks keep trailing.
  const evalLocks = (s.ddType || "eod") !== "static" && !/^(never locks in eval|no lock in eval)/i.test(String(s.lock || "").trim());
  const pace=firmId==="pace" ? paceTerms(planId,s.size) : {};
  return {
    version: plan.checked || PRESETS_CHECKED,
    eval: {
      ...(pace.softDaily ? {softDaily:true} : {}),
      start: s.size,
      target: s.target ?? null,
      dd: s.dd ?? null,
      ddType: s.ddType || "eod",
      lockFloor: s.dd && evalLocks ? (s.lockFloor ?? s.size + 100) : null,
      dll: s.dll ?? null,
      consistency: s.consistency ?? null,
      minDays: s.minDays ?? null,
      maxContracts: s.maxContracts || "",
    },
    funded: {
      ...guardDefaults(firmId,planId,s.size),
      ...pace,
      start: f.start ?? s.size,
      ...(f.reviewPayout ? { reviewPayout: true, lockOnPayout: !!f.lockOnPayout } : {}),
      target: null,
      dd: planId==="pace-discipline" ? null : f.dd ?? s.dd ?? null,
      ddType: f.ddType || s.ddType || "eod",
      lockFloor: f.neverLocks || planId==="pace-discipline" ? null : f.lockFloor ?? ((f.dd ?? s.dd) && (f.ddType || s.ddType) !== "static" ? s.size + 100 : null),
      dll: f.dll ?? null,
      consistency: f.consistency ?? guardDefaults(firmId,planId,s.size).consistency ?? null,
      minDays: f.payoutMinDays ?? null,
      winningDayMin: f.winningDayMin ?? null,
      minPayout: f.minPayout ?? null,
      payoutCap: f.payoutCap ?? null,
      payoutPct: pace.paceCaps ? 50 : payoutPctFrom(f.rules),
      maxPayouts: f.maxPayouts ?? null,
      lifetimeCap: f.lifetimeCap ?? null,
      split: f.split || "",
      maxContracts: pace.scale ? pace.microOnly ? s.maxContracts : pace.scale.at(-1)[1]+" minis / "+pace.scale.at(-1)[1]*10+" micros" : f.reviewPayout ? "" : s.maxContracts || "",
    },
    price: s.price ?? null,
    resetFee: s.resetFee ?? null,
    activationFee: s.activationFee ?? null,
    planType: plan.type,
  };
}

// "up to 50% of total profit" in a plan's payout notes: the share of profit you can take out per payout.
export function payoutPctFrom(text) {
  const m = /up to (\d{1,3})\s?% of (?:total |your )?(?:net )?profit/i.exec(String(text || ""));
  const n = m ? Number(m[1]) : null;
  return n && n > 0 && n <= 100 ? n : null;
}

// Your side of the profit split, like 0.9 for "90/10". A blank split counts as all of it.
export const splitShare = (split) => {
  const n = parseFloat(String(split || "").split("/")[0]);
  return n > 0 && n <= 100 ? n / 100 : 1;
};

// What a payout comes to from profit since the last one: what you can request (gross, after the
// firm's percent and cap) and what reaches you after the split.
export function payoutFigures(r = {}, cyclePnl = 0) {
  const pct = Number(r.payoutPct) > 0 ? Number(r.payoutPct) / 100 : 1;
  let gross = Math.max(0, cyclePnl + (r.balanceOffset ?? 0)) * pct;
  if (Number(r.payoutCap) > 0) gross = Math.min(gross, Number(r.payoutCap));
  if (r.lifetimeLeft!=null) gross=Math.min(gross,r.lifetimeLeft);
  if (r.paceCaps || r.buffer) {
    gross=Math.floor(gross*100+1e-7)/100;
    return {gross,net:Math.round(gross*splitShare(r.split)*100)/100,pct};
  }
  return { gross: Math.round(gross), net: Math.round(gross * splitShare(r.split)), pct };
}

// Whether a funded account meets its plan's payout rules. Plans that set neither minimum days nor a
// minimum payout aren't judged, since there's nothing to measure against.
export function payoutEligible(r = {}, cyclePnl, winDays) {
  if (r.reviewPayout || !(cyclePnl > 0) || (!r.minDays && !r.minPayout)) return false;
  if (r.minDays && !(winDays >= Number(r.minDays))) return false;
  if (r.minPayout && payoutFigures(r, cyclePnl).gross < Number(r.minPayout)) return false;
  return true;
}

export function blankRules(size) {
  const start = Number(size) || 0;
  return { start, target: null, dd: null, ddType: "eod", lockFloor: null, dll: null, consistency: null, minDays: null };
}

export function newAccount(fields = {}) {
  const now = isoDate();
  return {
    id: uid("acc"),
    kind: "account",
    firm: "",
    firmName: "",
    plan: "",
    planName: "",
    size: 50000,
    label: "",
    nickname: "",
    platform: "",
    status: "pending",
    purchasedAt: now,
    activatedAt: "",
    passedAt: "",
    fundedAt: "",
    liveAt: "",
    breachedAt: "",
    closedAt: "",
    resets: [],
    cost: null,
    fundedBy: "Card",
    linkedFrom: "",
    rules: { eval: blankRules(50000), funded: blankRules(50000) },
    notes: "",
    ...fields,
  };
}

export const accountName = (a) =>
  a.nickname || [a.firmName, a.size ? shortSize(a.size) : "", a.planName].filter(Boolean).join(" ") || a.label || "Account";

// The same name in two parts, so a title can show the firm on its own line above the account.
export const nameParts = (a) => {
  const name = a.nickname || [a.size ? shortSize(a.size) : "", a.planName].filter(Boolean).join(" ");
  return name && a.firmName ? { firm: a.firmName, name } : { firm: "", name: accountName(a) };
};

export const shortSize = (n) => (n >= 1000 ? Math.round(n / 1000) + "K" : String(n));

// Which phase an account was in on a given day, from its own dates.
export function phaseOn(account, date) {
  if (!account) return "none";
  if (account.firm === "personal") return "live";
  if (account.liveAt && date >= account.liveAt) return "live";
  if (account.fundedAt && date >= account.fundedAt) return "funded";
  if (account.status === "live" && !account.liveAt) return "live";
  if (account.status === "funded" && !account.fundedAt) return "funded";
  return "eval";
}

export function currentPhase(a) {
  if (a.firm === "personal" || a.status === "live") return "live";
  // The chosen stage takes precedence over dates retained from an earlier stage.
  if (a.status === "funded") return "funded";
  if (!ACTIVE.has(a.status) && a.fundedAt) return a.liveAt ? "live" : "funded";
  return "eval";
}

export function rulesFor(a, phase = currentPhase(a)) {
  const r = (phase === "eval" ? a.rules?.eval : a.rules?.funded) || blankRules(a.size);
  if (!a.plan || !a.firm) return r;
  // Accounts set up before 0.7.2 copied two things wrong from the plan library. Repair the copy as it's read,
  // only where it still holds the old default, so rules you typed yourself are left alone.
  const fresh = rulesFromPreset(a.firm, a.plan, a.size);
  const defaults=phase==="funded"?guardDefaults(a.firm,a.plan,a.size):{};
  const out = { ...defaults, ...r };
  if (a.firm==="pace") {
    if(phase==="funded") {
      const terms=paceTerms(a.plan,a.size);
      for(const [key,value] of Object.entries(terms)) if(out[key]===undefined) out[key]=value;
      if(terms.paceCaps && out.payoutPct==null) out.payoutPct=50;
    } else if(fresh.eval.softDaily) out.softDaily=true;
  }
  if(defaults.strictConsistency && r.consistency==null && !a.rules?.version) out.consistency=50;
  if (phase === "eval" && r.lockFloor != null && Number(r.lockFloor) === Number(r.start) + 100 && fresh.eval.lockFloor == null && r.dd == fresh.eval.dd) out.lockFloor = null;
  if (phase !== "eval" && out.payoutPct === undefined) out.payoutPct = fresh.funded.payoutPct;
  return out;
}

// The day the current phase started; trades and payouts before it do not count toward its rules.
export function phaseStart(a) {
  const phase = currentPhase(a);
  const base = phase === "live" ? a.liveAt : phase === "funded" ? a.fundedAt : a.activatedAt;
  const resets = (a.resets || []).filter((d) => !base || d >= base).sort();
  return resets.at(-1) || base || "";
}

export const tradesForAccount = (a, trades) => trades.filter((t) => t.account && t.account === a.label);

// Balance, drawdown floor, daily loss room, target progress and payout readiness, from closed trades.
export function accountMetrics(a, allTrades, txns = [], today = tradingToday()) {
  const phase = currentPhase(a);
  const r = {...rulesFor(a, phase)};
  const start = r.reviewPayout && r.start === 0 ? 0 : Number(r.start) || Number(a.size) || 0;
  const from = phaseStart(a);
  const trades = tradesForAccount(a, allTrades)
    .filter((t) => !from || t.date >= from)
    .sort((x, y) => (x.date + (x.exitTime || x.entryTime || "")).localeCompare(y.date + (y.exitTime || y.entryTime || "")));
  const payments = txns
    .filter((t) => t.accountId === a.id && t.type === "Payout" && (!from || t.date >= from))
    .sort((x, y) => x.date.localeCompare(y.date));
  const payouts = payments.filter(t => !t.pending);
  if (phase==="funded" && a.plan==="apex-eval" && apexTiers[a.size]) {
    r.payoutCap ??= apexTiers[a.size][1][payouts.length] ?? null;
    r.reserve = Number(a.size)+Number(r.dd)+100;
  }
  if (phase==="funded" && a.plan==="topstep-eval") r.balancePct=50;
  if (r.laterCap && payouts.length>=3 && r.payoutCap===rulesFromPreset(a.firm,a.plan,a.size).funded.payoutCap) r.payoutCap=r.laterCap;
  if (phase==="funded") applyPayoutTier(r,a,payouts.length);
  const lastPayout = payouts.at(-1)?.date || "";

  const days = new Map();
  for (const t of trades) days.set(t.date, (days.get(t.date) || 0) + (t.netPnl || 0));
  const dayList = [...days].sort(([x], [y]) => x.localeCompare(y));

  const equity = equityHistory(r,start,trades,payments,today,from);
  const {balance,floor,lowestRoom,dll}=equity;
  const dd=Number(r.dd)||0;
  const pnl = trades.reduce((s, t) => s + (t.netPnl || 0), 0);
  const todayPnl = days.get(today) || 0;
  const sinceLastPayout = dayList.filter(([d]) => !lastPayout || d > lastPayout);
  const cyclePnl = Math.round(sinceLastPayout.reduce((s, [,p])=>s+p,0)*100)/100;
  // Rebuild from persisted daily totals, including corrections and backfilled trades.
  const perCycle = phase === "funded" && r.consistencyWindow !== "phase";
  const bestDay = Math.round((perCycle ? sinceLastPayout : dayList).reduce((m,[,p])=>Math.max(m,p),0)*100)/100;
  const consistency = ratio(bestDay, perCycle ? cyclePnl : Math.round(pnl*100)/100);
  // A winning day is one at or above the firm's minimum, or any green day when the plan sets none.
  const winDays = r.winningDayMin ? sinceLastPayout.filter(([, p]) => p >= r.winningDayMin).length : sinceLastPayout.filter(([, p]) => p > 0).length;

  const m = {
    phase,
    rules: r,
    start,
    from,
    // Account rules always see every execution, including P&L-only entries.
    trades: trades.filter(countsAsTrade).length,
    pnl,
    balance,
    floor,
    room: floor != null ? balance - floor : null,
    roomPct: floor != null && dd ? Math.max(0, Math.min(1, (balance - floor) / dd)) : null,
    lowestRoom,
    todayPnl,
    ...equity,
    dllRoom: dll ? (equity.dailyHit ? 0 : dll + Math.min(0, todayPnl)) : null,
    target: r.target ? Number(r.target) : null,
    targetPct: r.target ? Math.max(0, pnl / Number(r.target)) : null,
    tradingDays: dayList.length,
    minDays: r.minDays ? Number(r.minDays) : null,
    bestDay,
    consistency,
    consistencyLimit: r.consistency ? Number(r.consistency) : null,
    consistencyOk: r.consistency ? consistency == null || (r.strictConsistency ? consistency < Number(r.consistency) : consistency <= Number(r.consistency)+1e-10) : true,
    payouts: payouts.length,
    paidOut: payouts.reduce((s, p) => s + p.amount, 0),
    cyclePnl,
    winDays,
    lastTrade: trades.at(-1)?.date || "",
    daily: dayList,
    hints: [],
  };
  if (trades.some(t=>t.netPnl==null || t.netPnl==="" || !Number.isFinite(Number(t.netPnl)))) m.missingPnl=true;
  if(a.firm==="pace") applyPace(m);
  if (phase === "funded") m.guard = assess(m,trades,payments,today);
  if (ACTIVE.has(a.status) && m.room != null && m.room <= 0 && (m.tradingDays || m.trades))
    m.hints.push({ kind: "breach", text: "Balance is at or below the drawdown floor." });
  if (a.status === "eval" && m.target && !m.floorHit && !m.dailyHit && m.pnl >= m.target && (!m.minDays || m.tradingDays >= m.minDays) && m.consistencyOk)
    m.hints.push({ kind: "passed", text: "Profit target reached with the minimum days." });
  if (a.status === "funded" && m.guard?.ready && payoutEligible(r, cyclePnl, winDays))
    m.hints.push({ kind: "payout", text: "Looks eligible for a payout request." });
  if (ACTIVE.has(a.status) && m.dllRoom != null && m.dllRoom <= m.dll * 0.25)
    m.hints.push({ kind: "dll", text: "Close to today's daily loss limit." });
  return m;
}

// Accounts the app set up from a trade's name start on that trade's day. When older trades for them come in
// later (an import of past Tradeify or Pace trades), move the start back so those trades count toward the rules.
// Only touches start dates the app set itself (purchase and activation still the same day).
export function backdateAutoAccounts(accounts, trades) {
  const first = new Map();
  for (const t of trades) {
    const k = t.account || "";
    if (t.date && (!first.has(k) || t.date < first.get(k))) first.set(k, t.date);
  }
  const out = [];
  for (const a of accounts) {
    if (!a.autoCreated || a.deleted || !a.activatedAt || a.activatedAt !== a.purchasedAt) continue;
    const d = first.get(a.label);
    if (d && d < a.activatedAt) out.push({ ...a, activatedAt: d, purchasedAt: d });
  }
  return out;
}

export function cashSummary(txns, accounts = null) {
  const ids = accounts ? new Set(accounts.map((a) => a.id)) : null;
  let spent = 0,
    received = 0,
    pending = 0;
  for (const t of txns) {
    if (ids && !ids.has(t.accountId)) continue;
    if (t.pending) {
      if (t.type === "Payout") pending += t.amount;
      continue;
    }
    if (INCOME.has(t.type)) received += t.amount;
    else spent += t.amount;
  }
  return { spent, received, pending, net: received - spent };
}

// Old journals keep accounts as labels on trades and stage changes in the Finance page.
// Build account records from them once, without touching the originals.
export function migrateLegacy({ trades, book, existing }) {
  const have = new Set(existing.filter((r) => r.kind === "account").map((a) => a.label));
  const accounts = [];
  const labels = [...new Set(trades.map((t) => t.account || "Live"))];
  for (const h of book?.history || []) if (!labels.includes(h.account)) labels.push(h.account);
  for (const p of book?.payments || []) if (!labels.includes(p.account)) labels.push(p.account);
  for (const label of labels) {
    if (have.has(label)) continue;
    const parsed = parseAccountLabel(label);
    if (parsed?.recognised && (parsed.planId || parsed.size) && label !== "Prop" && label !== "Live") {
      const first = trades.filter((t) => (t.account || "Live") === label).map((t) => t.date).sort()[0] || "";
      accounts.push(accountFromLabel(label, label, { purchasedAt: first, activatedAt: first, migrated: true }));
      continue;
    }
    const mine = trades.filter((t) => (t.account || "Live") === label).map((t) => t.date).sort();
    const history = (book?.history || []).filter((h) => h.account === label).sort((x, y) => x.date.localeCompare(y.date));
    const stageNow = history.at(-1)?.stage;
    const isLive = label === "Live" || stageNow === "Live";
    const isPaper = label.startsWith("Paper · ") || stageNow === "Practice";
    const firm = isLive ? "personal" : isPaper ? "paper" : guessFirm(label);
    const status = isLive
      ? "live"
      : stageNow === "Funded"
        ? "funded"
        : isPaper
          ? "eval"
          : "eval";
    const fundedAt = history.find((h) => h.stage === "Funded")?.date || "";
    accounts.push(
      newAccount({
        label,
        firm,
        firmName: firm === "personal" ? "Personal" : firm === "paper" ? "Paper" : firmById(firm)?.name || "",
        nickname: label === "Prop" ? "Prop (old trades, not yet split)" : label === "Live" ? "Personal live" : "",
        size: 0,
        status,
        purchasedAt: mine[0] || history[0]?.date || "",
        activatedAt: mine[0] || "",
        fundedAt,
        rules: { eval: blankRules(0), funded: blankRules(0) },
        migrated: true,
        notes: "Made from your existing trades. Add the firm, plan and size to turn on rule tracking.",
      }),
    );
  }
  const accByLabel = new Map([...existing.filter((r) => r.kind === "account"), ...accounts].map((a) => [a.label, a]));
  const haveTxn = new Set(existing.filter((r) => r.kind === "txn").map((t) => t.legacyId));
  const txns = (book?.payments || [])
    .filter((p) => !haveTxn.has(p.id))
    .map((p) => ({
      id: uid("txn"),
      kind: "txn",
      legacyId: p.id,
      accountId: accByLabel.get(p.account)?.id || "",
      date: p.date,
      type: TXN_TYPES.includes(p.kind) ? p.kind : INCOME.has(p.kind) ? "Other income" : "Other expense",
      amount: p.cents / 100,
      pending: false,
      note: p.note || "",
    }));
  return { accounts, txns };
}

export function guessFirm(label) {
  const l = String(label || "").toLowerCase();
  if (l.includes("tradeify")) return "tradeify";
  if (l.includes("pace")) return "pace";
  if (l.includes("lucid")) return "lucid";
  return "";
}

const squash = (s) => String(s || "").toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]/g, "");

// Reads what a platform's account picker shows, like "vega · Pace Flex C40 50K | 12f45b",
// and works out the firm, plan, size and stage so the account needs no typing.
export function parseAccountLabel(text) {
  const raw = String(text || "").trim().replace(/^Account\s*:\s*/i, "");
  if (!raw) return null;
  const [left, idPart] = raw.split("|").map((x) => x.trim());
  const parts = left.split(/\s+[·•]\s+/);
  const plan = parts.length > 1 ? parts.slice(1).join(" ") : parts[0];
  const nick = parts.length > 1 ? parts[0] : "";
  const flat = squash(plan);
  const sizeMatch = /(\d+(?:\.\d+)?)\s*k\b/i.exec(plan) || /\b(\d{2,3}),?000\b/.exec(plan);
  const size = sizeMatch ? Math.round(Number(sizeMatch[1]) * 1000) : 0;
  const paper = /\b(practice|paper|demo|sim)\b/i.test(plan);
  let firm = paper ? "paper" : guessFirm(plan);
  let planId = "";
  let planName = "";
  if (firm && firm !== "paper") {
    let best = null;
    for (const p of firmById(firm).plans) {
      const keys = [squash(p.name), squash(p.name.split(" ")[0])].filter((k) => k.length > 3 && k !== firm);
      for (const k of keys) if (flat.includes(k) && (!best || k.length > best.k.length)) best = { k, p };
    }
    if (best) {
      if(firm==="pace" && best.p.id.startsWith("pace-labs") && size===25000)
        best.p=planById("pace","pace-labs-drop-002");
      planId = best.p.id;
      planName = best.p.name.replace(/\s*\(.*\)\s*/, "").trim();
      if (firm === "tradeify" && planId.startsWith("tradeify-select")) {
        if (/\b30\b/.test(plan)) planId = "tradeify-select-30";
        else if (/\b50\b(?!\s*k)/i.test(plan)) planId = "tradeify-select-50";
      }
    } else {
      const words = plan.replace(/\d+(?:\.\d+)?\s*k\b/i, "").replace(new RegExp("\\b(" + firmById(firm).name.split(" ")[0] + ")(\\s+futures)?\\b", "i"), "").trim();
      planName = words.replace(/\s+/g, " ");
    }
  }
  const type = planId ? planById(firm, planId)?.type : "";
  const status = /\blive\b/i.test(raw)
    ? "live"
    : /\b(funded|pa|xfa|performance)\b/i.test(raw) || type === "instant"
      ? "funded"
      : "eval";
  const id = idPart || (parts.length === 1 && !firm && !size ? left : "");
  return { firm, planId, planName, size, nickname: nick, id, status, recognised: !!(firm || size) };
}

// A full account built from a picker label, with the plan's rules and price copied in.
export function accountFromLabel(text, label, extra = {}) {
  const p = parseAccountLabel(text);
  if (!p?.recognised) return null;
  // An unknown size stays unknown (0) rather than a guessed 50K, unless the plan only comes in one size.
  const sizes = p.planId ? planById(p.firm, p.planId)?.sizes || [] : [];
  const size = p.size || (sizes.length === 1 ? sizes[0].size : 0);
  const preset = p.planId ? rulesFromPreset(p.firm, p.planId, size) : null;
  return newAccount({
    label,
    firm: p.firm,
    firmName: p.firm === "paper" ? "Paper" : firmById(p.firm)?.name || "",
    plan: p.planId,
    planName: p.planName,
    size,
    nickname: p.nickname ? p.nickname[0].toUpperCase() + p.nickname.slice(1) : "",
    status: p.firm === "paper" ? "eval" : p.status,
    cost: null,
    rules: preset ? { eval: preset.eval, funded: preset.funded, price: preset.price } : { eval: blankRules(size), funded: blankRules(size) },
    sourceLabel: String(text).slice(0, 120),
    autoCreated: true,
    notes: "Set up automatically from the name your platform shows. Check the plan and dates.",
    ...extra,
  });
}

// How close a funded account is to its next payout, from winning days and profit since the last one.
export function payoutProgress(m) {
  if (m.phase !== "funded" || m.rules?.reviewPayout) return null;
  const parts = [];
  if (m.minDays && m.winDays != null) parts.push(m.winDays / m.minDays);
  else if (m.minDays) parts.push(m.tradingDays / m.minDays);
  const target=m.guard?.target ?? Number(m.rules?.minPayout);
  if (target) parts.push(Math.max(0, m.cyclePnl) / target);
  if (!parts.length) return null;
  return Math.max(0, Math.min(1, Math.min(...parts)));
}

// Rules an active account is close to breaking, worst first.
export function ruleWarnings(a, m) {
  if (!ACTIVE.has(a.status) || a.status === "pending") return [];
  const out = [];
  if (m.floorHit && m.room > 0) out.push({kind:"floor",level:3,text:"drawdown floor touched on "+m.floorHit+" · verify with firm"});
  if (m.room != null && (m.tradingDays || m.trades) && m.roomPct <= 0.25)
    out.push({ kind: m.room <= 0 ? "breach" : "floor", level: m.room <= 0 ? 3 : 2, text: m.room <= 0 ? "at the drawdown floor" : `$${Math.round(m.room).toLocaleString("en-US")} above the floor`, value: m.room });
  if (m.dll && (m.dailyHit || m.todayPnl < 0) && m.dllRoom <= m.dll * 0.3)
    out.push({ kind: "dll", level: m.dllRoom <= 0 ? 3 : 2, text: m.dllRoom <= 0 ? "daily loss limit hit" : `$${Math.round(m.dllRoom).toLocaleString("en-US")} daily loss left`, value: m.dllRoom });
  if (m.consistencyLimit && m.consistency != null && m.tradingDays > 1 && m.consistency >= m.consistencyLimit * 0.85)
    out.push({ kind: "consistency", level: m.consistency > m.consistencyLimit ? 2 : 1, text: `best day ${Math.round(m.consistency)}% of profit, cap ${m.consistencyLimit}%`, value: m.consistency });
  return out.sort((x, y) => y.level - x.level);
}

// Money in and out by firm, plus the total. Fees with no account count under "Other".
export function moneyByFirm(accounts, txns) {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const firms = new Map();
  const total = { firm: "All firms", in: 0, out: 0, pending: 0, accounts: 0 };
  for (const a of accounts) {
    if (a.firm === "personal" || a.firm === "paper") continue;
    const k = a.firmName || "Other";
    const f = firms.get(k) || firms.set(k, { firm: k, in: 0, out: 0, pending: 0, accounts: 0 }).get(k);
    f.accounts++;
    total.accounts++;
  }
  for (const t of txns) {
    const a = byId.get(t.accountId);
    const k = a?.firmName || "Other";
    const f = firms.get(k) || firms.set(k, { firm: k, in: 0, out: 0, pending: 0, accounts: 0 }).get(k);
    const amt = Number(t.amount) || 0;
    if (t.pending) {
      if (t.type === "Payout") (f.pending += amt), (total.pending += amt);
    } else if (INCOME.has(t.type)) (f.in += amt), (total.in += amt);
    else (f.out += amt), (total.out += amt);
  }
  const rows = [...firms.values()].filter((f) => f.in || f.out || f.pending || f.accounts).map((f) => ({ ...f, net: f.in - f.out }));
  rows.sort((x, y) => y.out + y.in - (x.out + x.in));
  return { rows, total: { ...total, net: total.in - total.out } };
}

// ---- Saved plans: rules you entered once, reused for the next account of the same plan ----
const slug = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hasRules = (r) => r && ["target", "dd", "dll", "consistency", "minDays", "minPayout", "payoutCap", "split"].some((k) => r[k] != null && r[k] !== "");

// A custom plan (not one the app knows) with rules filled in becomes a saved plan, matched by firm, name and size.
export function templateFrom(a, { force = false } = {}) {
  if (a.firm === "personal" || a.firm === "paper" || (a.plan && !force)) return null;
  if (!hasRules(a.rules?.eval) && !hasRules(a.rules?.funded)) return null;
  const firm = a.firm === "other" ? slug(a.firmName) || "other" : a.firm;
  const id = a.planTemplate || `plan_${firm}_${slug(a.planName) || "custom"}_${a.size || 0}`;
  return { id, kind: "plan", firm: a.firm, firmName: a.firmName, plan: a.plan || "", planName: a.planName || "Custom", size: a.size, price: a.cost ?? null, rules: { eval: a.rules.eval, funded: a.rules.funded }, autoAdd: true };
}

// The saved plan that matches an account's firm, plan name and size, if there is one.
export function matchSavedPlan(a, plans = []) {
  const name = slug(a.planName);
  return plans.find((t) => t.firm === a.firm && Number(t.size) === Number(a.size) && (t.plan && a.plan ? t.plan === a.plan : slug(t.planName) === name)) || null;
}

