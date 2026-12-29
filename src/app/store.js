// App data: trades from the journal's store, accounts and payouts from the meta store, and the global filters.
import { initMode, getStore, state, storageMode, getBook } from "../state.js";
import { tradeToRow, outcomeOf } from "../trade.js";
import { metaStore } from "./meta.js";
import { migrateLegacy, backdateAutoAccounts } from "./model.js";
import { enrich } from "./analytics.js";
import { demoSeed } from "./demo.js";
import { setDayMode } from "./market.js";
import { smartConfig, spotHabits } from "./smart.js";

const FILTER_KEY = "tj2_filters";
const defaultFilters = () => ({ range: "all", accounts: [], firms: [], phases: [], instruments: [], statuses: [], gamble: "include" });

export const app = {
  demo: false,
  trades: [],
  enriched: [],
  allTrades: [],
  backtests: [],
  accounts: [],
  txns: [],
  reviews: [],
  days: [],
  plans: [],
  logos: [],
  settings: { id: "settings", kind: "settings", locations: ["Home", "Camp", "Out"], defaultLocation: "" },
  filters: defaultFilters(),
  meta: null,
  loaded: false,
  loadError: "",
  headersChecked: false,
  listeners: new Set(),
};

export const onChange = (fn) => app.listeners.add(fn);
const emit = () => app.listeners.forEach((fn) => fn());

export function journalKey() {
  return (
    state.cfg?.spreadsheetId ||
    state.cfg?.scriptUrl?.split("/s/")[1]?.split("/")[0] ||
    storageMode() ||
    "none"
  );
}

export function initApp() {
  // eslint-disable-next-line no-undef
  app.demo = (typeof __FORCE_DEMO__ !== "undefined" && __FORCE_DEMO__) || new URLSearchParams(location.search).has("demo");
  initMode({ demo: app.demo });
  try {
    if (!app.demo) app.filters = { ...defaultFilters(), ...JSON.parse(localStorage.getItem(FILTER_KEY) || "{}") };
  } catch {}
}

export const isConfigured = () => !!storageMode();

export function makeMeta() {
  app.meta = metaStore({ cfg: state.cfg, mode: storageMode(), demo: app.demo, journalKey: journalKey() });
}

function readMeta(records) {
  app.accounts = records.filter((r) => r.kind === "account" && !r.deleted);
  app.txns = records.filter((r) => r.kind === "txn" && !r.deleted);
  app.reviews = records.filter((r) => r.kind === "review" && !r.deleted);
  app.days = records.filter((r) => r.kind === "day" && !r.deleted);
  app.plans = records.filter((r) => r.kind === "plan" && !r.deleted);
  app.habitRecs = records.filter((r) => r.kind === "habit" && !r.deleted);
  app.logos = records.filter((r) => r.kind === "logo" && !r.deleted);
  const s = records.find((r) => r.kind === "settings" && !r.deleted);
  // A different journal may have no mentor preferences of its own.
  app.settings = { ...app.settings, ...s, mentor: s?.mentor };
  setDayMode(app.settings.dayMode);
  splitTrades(enrich(app.trades, app.accounts, app.days, habitState()));
}

// Habit tags the app spots, with your approvals. Worked out again whenever trades or approvals change.
let spottedFor = null;
let spotted = new Map();
export function habitState() {
  const cfg = smartConfig(app.settings);
  if (spottedFor !== app.trades) {
    spottedFor = app.trades;
    spotted = spotHabits(app.trades);
  }
  return { on: cfg.habits, review: cfg.reviewHabits, spotted, decisions: new Map((app.habitRecs || []).map((r) => [r.tradeId, r.tags || {}])) };
}

// Approve or dismiss spotted tags. decisions: [{ tradeId, tag, ok }].
export async function decideHabits(decisions) {
  const byTrade = new Map();
  const have = new Map((app.habitRecs || []).map((r) => [r.tradeId, r]));
  for (const { tradeId, tag, ok } of decisions) {
    const rec = byTrade.get(tradeId) || { ...(have.get(tradeId) || { id: "habit_" + tradeId, kind: "habit", tradeId, tags: {} }) };
    rec.tags = { ...rec.tags, [tag]: ok ? "yes" : "no" };
    byTrade.set(tradeId, rec);
  }
  if (byTrade.size) await saveRecords([...byTrade.values()]);
}

export async function loadAll() {
  if (!app.meta) makeMeta();
  if (app.demo && !app.seeded) {
    app.seeded = true;
    const before = await getStore().loadTrades();
    const have = new Set(before.map((t) => t.id));
    const seeded = demoSeed(before);
    for (const t of seeded.trades) await (have.has(t.id) ? getStore().update(tradeToRow(t)) : getStore().append(tradeToRow(t)));
    await app.meta.put(seeded.records);
  }
  app.loadError = "";
  const [trades, records] = await Promise.all([
    getStore()
      .loadTrades()
      .catch((e) => {
        app.loadError = e.name === "NeedsSignIn" ? "signin" : e.message || "load";
        return app.trades;
      }),
    app.meta.sync(),
  ]);
  app.trades = trades;
  readMeta(records.filter((r) => !r.deleted));
  await autoMigrate(records);
  app.loaded = true;
  emit();
}

// Accounts for trade labels the app has never seen, and the old Finance page's records, made once.
async function autoMigrate(allRecords) {
  let book = null;
  try {
    book = getBook();
  } catch {}
  const { accounts, txns } = migrateLegacy({ trades: app.trades, book, existing: allRecords });
  const fresh = [...accounts, ...txns];
  if (!app.demo) fresh.push(...backdateAutoAccounts(allRecords.filter((r) => r.kind === "account" && !r.deleted), app.trades));
  if (!fresh.length) return;
  await app.meta.put(fresh);
  readMeta(app.meta.records());
}

export function setFilters(next) {
  app.filters = { ...app.filters, ...next };
  if (!app.demo) try { localStorage.setItem(FILTER_KEY, JSON.stringify(app.filters)); } catch { /* Session only. */ }
  emit();
}
export const resetFilters = () => setFilters(defaultFilters());

export async function saveRecords(recs) {
  await app.meta.put(recs);
  readMeta(app.meta.records());
  emit();
}
// Backtest and sim trades are kept apart, so they never move your real P&L, streaks or recaps.
// app.enriched holds live trades only; the Trades screen can still show backtests on their own.
function splitTrades(all) {
  app.allTrades = all;
  app.enriched = all.filter((t) => !t._bt);
  app.backtests = all.filter((t) => t._bt);
}

export async function removeRecord(rec) {
  await app.meta.remove(rec);
  readMeta(app.meta.records());
  emit();
}

export async function ensureHeaders() {
  if (app.headersChecked || app.demo) return;
  app.headersChecked = true;
  try {
    await getStore().ensureHeaders?.();
  } catch {
    app.headersChecked = false;
  }
}

export async function saveTrade(trade, isNew) {
  await ensureHeaders();
  trade.outcome = trade.outcome || outcomeOf(Number(trade.netPnl) || 0);
  const row = tradeToRow(trade);
  const store = getStore();
  if (isNew) await store.append(row);
  else await store.update(row);
  await refreshTrades();
}

export async function saveTrades(trades) {
  await ensureHeaders();
  for (const t of trades) await getStore().update(tradeToRow(t));
  await refreshTrades();
}

export async function deleteTrade(id) {
  await getStore().remove(id);
  await refreshTrades();
}

export async function refreshTrades() {
  try {
    app.trades = await getStore().loadTrades();
  } catch (e) {
    app.loadError = e.name === "NeedsSignIn" ? "signin" : e.message;
  }
  splitTrades(enrich(app.trades, app.accounts, app.days, habitState()));
  await autoMigrate(app.meta.everything());
  emit();
}

export const accountById = (id) => app.accounts.find((a) => a.id === id);
export const accountByLabel = (label) => app.accounts.find((a) => a.label === label);
export const txnsFor = (id) => app.txns.filter((t) => t.accountId === id).sort((a, b) => b.date.localeCompare(a.date));
export const syncStatus = () => ({ meta: app.meta?.status, pending: app.meta?.pending() || 0, stale: !!getStore()?.stale, mode: storageMode() });
