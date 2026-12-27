// App state, settings in localStorage (or memory in demo mode), and picking the storage backend.
import {
  DEMO_CONFIG,
  DEMO_YEAR,
  generateDemoTrades,
} from "./demo.js";
import { getToken, tokenExpired } from "./google/auth.js";
import { sheetsStore } from "./google/sheets.js";
import { appsScriptStore } from "./stores/apps-script.js";
import { localStore, memoryStore } from "./stores/local.js";
import { offlineStore } from "./stores/offline.js";
import { cloudApi, cloudStore } from "./stores/cloud.js";
import { filterAccounts } from "./trade.js";
import { forStage,validateBook } from "./ledger.js";

const CONFIG_KEY = "tj_config";

const COPY_TRADERS_KEY = "tj_cts";

export const state = {
  demo: false,
  cfg: null,
  trades: [],
  loadedAt: 0,
  account: "all",
  stage: "",
  editingId: null,
  reviewId: null,
  heatmapYear: new Date().getFullYear(),
};

const demoStorage = new Map();

const prefs = {
  get(key, fallback) {
    if (state.demo) {
      return demoStorage.has(key)
        ? structuredClone(demoStorage.get(key))
        : fallback;
    }
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    if (state.demo) {
      demoStorage.set(key, structuredClone(value));
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  },
  remove(key) {
    if (state.demo) {
      demoStorage.delete(key);
    } else {
      localStorage.removeItem(key);
    }
  },
};

let store = null;

// The cloud journal's record cache goes too, so the next person on this browser starts clean.
const SYNC_KEYS = ["tj_cache", "tj_outbox", "tj_moved", "tj_meta_cloud", "tj_meta_dirty_cloud"];

function createStore(cfg) {
  if (cfg?.mode === "local") {
    return localStore();
  }
  const opts = {
    storage: localStorage,
    onFlush: (result) =>
      dispatchEvent(
        new CustomEvent("tj:flushed", {
          detail: result,
        }),
      ),
  };
  if (cfg?.mode === "cloud") return offlineStore(cloudStore(cloudApi({ getToken, onExpired: tokenExpired })), opts);
  return cfg?.mode === "google"
    ? offlineStore(
        sheetsStore({
          spreadsheetId: cfg.spreadsheetId,
          getToken,
          onExpired: tokenExpired,
        }),
        opts,
      )
    : cfg?.scriptUrl
      ? offlineStore(appsScriptStore(cfg.scriptUrl, cfg.scriptKey), opts)
      : null;
}

export const pendingCount = () => getStore()?.outbox?.size() || 0;

export function initMode({ demo = false } = {}) {
  state.demo = demo;
  if (demo) {
    state.cfg = {
      ...DEMO_CONFIG,
    };
    store = memoryStore(generateDemoTrades());
    state.heatmapYear = DEMO_YEAR;
  } else {
    state.cfg = prefs.get(CONFIG_KEY, null);
    store = null;
  }
}

export const getStore = () => store || (store = createStore(state.cfg));

export function storageMode() {
  return state.demo
    ? "demo"
    : state.cfg?.mode === "local" || state.cfg?.mode === "google" || state.cfg?.mode === "cloud"
      ? state.cfg.mode
      : state.cfg?.scriptUrl
        ? "sheet"
        : null;
}

function resetReceiver() {
  if (state.demo) return;
  localStorage.removeItem("tj_auto_receive");
  window.dispatchEvent(new Event("tj:receiver-reset"));
}

export function saveConfig(cfg) {
  resetReceiver();
  state.cfg = cfg;
  prefs.set(CONFIG_KEY, cfg);
  if (!state.demo) {
    store = createStore(cfg);
  }
}

export function clearSyncData() {
  if (!state.demo) {
    SYNC_KEYS.forEach((key) => localStorage.removeItem(key));
  }
}

export function forgetConfig() {
  resetReceiver();
  prefs.remove(CONFIG_KEY);
  clearSyncData();
}

export function forgetAll() {
  forgetConfig();
  prefs.remove(COPY_TRADERS_KEY);
}

export function visibleTrades() {
  return scopedRows(state.trades);
}

const bookKey = () => "tj_finance_" + (state.cfg?.spreadsheetId ||
  state.cfg?.scriptUrl?.split("/s/")[1]?.split("/")[0] || storageMode());

export const getBook = () => prefs.get(bookKey(), {payments:[],history:[]});
export const saveBook = book => prefs.set(bookKey(), validateBook(book));

export function scopedRows(rows) {
  const matching = filterAccounts(rows,state.account);
  return state.stage ? forStage(matching,getBook().history,state.stage) : matching;
}

export const tradeById = (id) =>
  state.trades.find((trade) => trade.id === String(id));
