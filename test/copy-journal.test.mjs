import test from "node:test";
import assert from "node:assert/strict";
import { copyJournal, mergeTrades } from "../src/app/copy-journal.js";
import { memoryStore } from "../src/stores/local.js";
import { sheetsStore } from "../src/google/sheets.js";
import { tradeToRow } from "../src/trade.js";
import { COLUMNS } from "../src/constants.js";

const legs = { entry: [{ qty: 1, price: 10 }, { qty: 1, price: 11 }], exit: [{ qty: 2, price: 12 }] };
const trade = (id, more = {}) => tradeToRow({ id, date: "2026-12-29", instrument: "MNQ", netPnl: 50, notes: "", ...more });
const metaOf = (records, status = "synced") => ({ status, sync: async () => {}, everything: () => records });
function targetOf(store, records = []) {
  return {
    records,
    loadTrades: () => store.loadTrades(),
    saveTrades: (rows) => mergeTrades(store, rows),
    saveRecords: async (r) => void records.push(...r),
    loadRecords: async () => records,
  };
}
const account = { id: "acc_1", kind: "account" };

test("A move copies every trade and record, partial fills included", async () => {
  const to = memoryStore([]);
  const target = targetOf(to);
  const n = await copyJournal({ store: memoryStore([trade("a", { legs, notes: "hi" }), trade("b")]), meta: metaOf([account, { id: "x", kind: "txn", deleted: true }]), target });
  assert.deepEqual(n, { trades: 2, records: 1 });
  const a = (await to.loadTrades()).find((t) => t.id === "a");
  assert.deepEqual(a.legs, legs);
  assert.equal(a.notes, "hi");
  assert.equal(target.records.length, 2, "deletions go too, so deleted items don't come back");
});

test("Moving back updates edited trades and keeps ones only the target has", async () => {
  const to = memoryStore([trade("a", { netPnl: 1 }), trade("old")]);
  await mergeTrades(to, [trade("a", { netPnl: 99 }), trade("new")]);
  const got = Object.fromEntries((await to.loadTrades()).map((t) => [t.id, t.netPnl]));
  assert.deepEqual(got, { a: 99, old: 50, new: 50 });
});

test("Nothing is copied from an out-of-date journal", async () => {
  const to = memoryStore([]);
  const target = targetOf(to);
  const store = memoryStore([trade("a")]);
  await assert.rejects(copyJournal({ store: { ...store, stale: true }, meta: metaOf([]), target }), /Couldn't reach your journal/);
  await assert.rejects(copyJournal({ store: { ...store, outbox: { size: () => 1 } }, meta: metaOf([]), target }), /Couldn't reach your journal/);
  await assert.rejects(copyJournal({ store, meta: metaOf([], "error"), target }), /accounts and payouts/);
  assert.equal((await to.loadTrades()).length, 0);
});

test("A move stops if something didn't arrive or the journal changed meanwhile", async () => {
  const store = memoryStore([trade("a")]);
  const target = targetOf(memoryStore([]));
  await assert.rejects(copyJournal({ store, meta: metaOf([account]), target: { ...target, saveTrades: async () => {} } }), /1 items didn't arrive/);
  const adds = { ...target, saveRecords: async (r) => { await target.saveRecords(r); await store.append(trade("late")); } };
  await assert.rejects(copyJournal({ store, meta: metaOf([account]), target: adds }), /changed while/);
});

test("Many sheet edits go to the right rows in one request", async () => {
  const sent = [];
  const fetch = async (url, init) => {
    if (init.method === "POST") sent.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ values: [["id"], ["a"], ["b"], ["c"]] }) };
  };
  const store = sheetsStore({ spreadsheetId: "S", getToken: async () => "t", fetch });
  await store.updateMany([trade("c"), trade("a")]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /\/S\/values:batchUpdate$/);
  assert.deepEqual(sent[0].body.data.map((d) => [d.range, d.values[0][0], d.values[0].length]), [["Trades!A4", "c", COLUMNS.length], ["Trades!A2", "a", COLUMNS.length]]);
  await assert.rejects(store.updateMany([trade("zz")]), /not found/);
});
