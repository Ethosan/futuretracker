// Move my journal to Floe cloud: copies every trade and record from where they live now (your
// Google Sheet or this device) into Floe's own database, then switches the app over. Nothing is
// deleted: the Sheet and the device copy stay as they were.
import { getStore, saveConfig, state } from "../state.js";
import { getToken, tokenExpired } from "../google/auth.js";
import { cloudApi } from "../stores/cloud.js";
import { pickColumns } from "../trade.js";
import { app } from "./store.js";

export async function moveToCloud({ api = null, onStep = () => {} } = {}) {
  await getToken({ interactive: true });
  const cloud = api || cloudApi({ getToken, onExpired: tokenExpired });
  onStep("Reading your journal");
  // Fresh copies first, so nothing just added on another device is left behind. If the sheet
  // can't be reached, stop rather than move an old copy.
  const store = getStore();
  const trades = await store.loadTrades();
  if (store.stale || (store.outbox && store.outbox.size())) throw new Error("Couldn't reach your journal to read the latest copy. Nothing was moved; try again with a connection.");
  if (app.meta) {
    await app.meta.sync();
    if (app.meta.status !== "synced" && app.meta.status !== "device") throw new Error("Couldn't read your latest accounts and payouts. Nothing was moved; try again with a connection.");
  }
  const records = app.meta ? app.meta.everything() : [];
  onStep(`Copying ${trades.length} trades and ${records.length} other items`);
  await cloud.sync([
    ...trades.map((t) => ({ id: String(t.id), kind: "trade", data: pickColumns(t) })),
    ...records.filter((r) => r?.id && r?.kind).map((r) => ({ id: String(r.id), kind: String(r.kind), data: r, deleted: !!r.deleted })),
  ]);
  // Check what arrived before switching, so a half-finished copy never becomes the journal.
  const { items } = await cloud.sync([], 0);
  const got = new Set(items.map((i) => i.id));
  const missing = [...trades.map((t) => String(t.id)), ...records.map((r) => String(r.id))].filter((id) => !got.has(id));
  if (missing.length) throw new Error(`${missing.length} items didn't reach Floe cloud. Nothing was switched; try again.`);
  const from = state.cfg?.mode;
  saveConfig({ mode: "cloud", movedFrom: from, movedAt: new Date().toISOString() });
  return { trades: trades.length, records: records.length };
}
