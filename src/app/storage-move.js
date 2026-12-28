// Changes where the journal is saved: Floe cloud, a sheet in the person's Google Drive, or this device.
// Everything is copied and checked first, then the app switches. The old copy stays where it was.
import { getStore, saveConfig, state, storageMode } from "../state.js";
import { getToken, tokenExpired } from "../google/auth.js";
import { findOrCreateSpreadsheet, sheetsStore } from "../google/sheets.js";
import { cloudApi, cloudStore } from "../stores/cloud.js";
import { localStore } from "../stores/local.js";
import { copyJournal, mergeTrades } from "./copy-journal.js";
import { metaStore } from "./meta.js";
import { app } from "./store.js";

const auth = { getToken, onExpired: tokenExpired };
const usesGoogle = (mode) => mode === "cloud" || mode === "google";

async function openTarget(to) {
  if (to === "cloud") {
    const store = cloudStore(cloudApi(auth));
    return { cfg: { mode: "cloud" }, key: "cloud", store, saveTrades: (rows) => (rows.length ? store.appendMany(rows) : null) };
  }
  if (to === "google") {
    const { spreadsheetId } = await findOrCreateSpreadsheet(auth);
    const store = sheetsStore({ spreadsheetId, ...auth });
    await store.ensureHeaders();
    return { cfg: { mode: "google", spreadsheetId }, key: spreadsheetId, store, saveTrades: (rows) => mergeTrades(store, rows) };
  }
  const store = localStore();
  return { cfg: { mode: "local" }, key: "local", store, saveTrades: (rows) => mergeTrades(store, rows) };
}

export async function moveJournal(to, { onStep = () => {} } = {}) {
  const from = storageMode();
  if (!["cloud", "google", "local"].includes(to) || to === from || from === "demo") throw new Error("Pick a different place to save your journal.");
  if (usesGoogle(from) || usesGoogle(to)) {
    onStep("Signing in with Google");
    await getToken({ interactive: true });
  }
  const { cfg, key, store, saveTrades } = await openTarget(to);
  const meta = metaStore({ cfg, mode: to, demo: false, journalKey: key });
  // The meta store keeps failed changes for later instead of throwing, so ask it how it went.
  const settled = () => {
    if (meta.status !== "synced" && meta.status !== "device") throw new Error("Couldn't copy your accounts and payouts. Nothing was switched; try again with a connection.");
  };
  const old = getStore();
  const count = await copyJournal({
    store: old,
    meta: app.meta,
    onStep,
    target: {
      loadTrades: () => store.loadTrades(),
      saveTrades,
      async saveRecords(records) {
        if (!records.length) return;
        await meta.put(records);
        settled();
      },
      async loadRecords() {
        await meta.sync();
        settled();
        return meta.everything();
      },
    },
  });
  old.forget?.(); // the offline cache of the old place; its outbox was just checked to be empty
  saveConfig({ ...cfg, ...(state.cfg?.timezone ? { timezone: state.cfg.timezone } : {}), movedFrom: from, movedAt: new Date().toISOString() });
  return count;
}
