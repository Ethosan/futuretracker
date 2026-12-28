// Copies one journal into another and checks it arrived. It never switches the app over or deletes
// anything itself, so a copy that stops halfway leaves the person exactly where they were.
import { tradeToRow } from "../trade.js";

const LATEST = ["synced", "device", "old-script"]; // records are complete: synced, or only ever kept here

async function readAll(store, meta) {
  const trades = await store.loadTrades();
  if (store.stale || store.outbox?.size()) throw new Error("Couldn't reach your journal to read the latest copy. Nothing was moved; try again with a connection.");
  if (meta) {
    await meta.sync();
    if (!LATEST.includes(meta.status)) throw new Error("Couldn't read your latest accounts and payouts. Nothing was moved; try again with a connection.");
  }
  // Rows, not bare trades: partial fills are packed inside a row's notes.
  return { rows: trades.map(tradeToRow), records: (meta?.everything() || []).filter((r) => r?.id && r?.kind) };
}

// store and meta are the journal in use. target: { loadTrades, saveTrades, loadRecords, saveRecords }.
export async function copyJournal({ store, meta, target, onStep = () => {} }) {
  onStep("Reading your journal");
  const from = await readAll(store, meta);
  const live = from.records.filter((r) => !r.deleted).length;
  onStep(`Copying ${from.rows.length} trades and ${live} other items`);
  await target.saveTrades(from.rows);
  await target.saveRecords(from.records);
  onStep("Checking everything arrived");
  const got = new Set([...(await target.loadTrades()), ...(await target.loadRecords())].map((x) => String(x.id)));
  const missing = [...from.rows, ...from.records.filter((r) => !r.deleted)].filter((x) => !got.has(String(x.id)));
  if (missing.length) throw new Error(`${missing.length} items didn't arrive. Nothing was switched; try again.`);
  // A trade the Recorder sent, or an edit on another device, while this was copying would be left behind.
  if (JSON.stringify(await readAll(store, meta)) !== JSON.stringify(from)) throw new Error("Your journal changed while it was being copied. Nothing was switched; try again.");
  return { trades: from.rows.length, records: live };
}

// Saves rows into a store that may hold some already: new ones are added, changed ones updated, and
// trades only the target has are left alone.
export async function mergeTrades(store, rows) {
  const have = new Map((await store.loadTrades()).map((t) => [String(t.id), JSON.stringify(tradeToRow(t))]));
  const added = rows.filter((r) => !have.has(String(r.id)));
  const changed = rows.filter((r) => have.has(String(r.id)) && have.get(String(r.id)) !== JSON.stringify(r));
  if (added.length) await store.appendMany(added);
  if (changed.length) {
    if (store.updateMany) await store.updateMany(changed);
    else for (const r of changed) await store.update(r);
  }
}
