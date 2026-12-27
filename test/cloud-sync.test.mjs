import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { sync, SyncError, MAX_CHANGES } from "../functions/_lib/sync-core.js";
import { userFromRequest } from "../functions/_lib/auth.js";

// A tiny stand-in for D1 on top of Node's built-in SQLite, running the real migration.
function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_floe.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => db.prepare(sql).run(...args),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { db.exec("BEGIN"); try { for (const s of list) await s.run(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } } };
}

test("Changes are saved and come back to another device", async () => {
  const db = d1();
  const a = await sync(db, "g:1", { since: 0, changes: [{ id: "t1", kind: "trade", data: { netPnl: 120 } }, { id: "acc_1", kind: "account", data: { firm: "tradeify" } }] }, 1000);
  assert.equal(a.items.length, 2);
  const b = await sync(db, "g:1", { since: 0 }, 2000);
  assert.deepEqual(b.items.map((i) => i.id).sort(), ["acc_1", "t1"]);
  assert.equal(b.items.find((i) => i.id === "t1").data.netPnl, 120);
  const c = await sync(db, "g:1", { since: 1000 }, 3000);
  assert.equal(c.items.length, 0, "nothing new since the last sync");
});

test("Each person only ever sees their own items", async () => {
  const db = d1();
  await sync(db, "g:1", { changes: [{ id: "t1", kind: "trade", data: { netPnl: 5 } }] }, 1000);
  await sync(db, "g:2", { changes: [{ id: "t1", kind: "trade", data: { netPnl: -9 } }] }, 1100);
  const one = await sync(db, "g:1", { since: 0 }, 1200);
  assert.equal(one.items.length, 1);
  assert.equal(one.items[0].data.netPnl, 5);
  await assert.rejects(sync(db, "", { since: 0 }), (e) => e instanceof SyncError && e.status === 401);
});

test("Edits and deletes replace the item and sync as changes", async () => {
  const db = d1();
  await sync(db, "g:1", { changes: [{ id: "t1", kind: "trade", data: { netPnl: 5 } }] }, 1000);
  await sync(db, "g:1", { changes: [{ id: "t1", kind: "trade", data: { netPnl: 7 } }] }, 2000);
  await sync(db, "g:1", { changes: [{ id: "t1", kind: "trade", deleted: true }] }, 3000);
  const r = await sync(db, "g:1", { since: 2500 }, 4000);
  assert.deepEqual(r.items, [{ id: "t1", kind: "trade", data: null, updatedAt: 3000, deleted: true }]);
});

test("Bad input is refused before anything is written", async () => {
  const db = d1();
  await assert.rejects(sync(db, "g:1", { changes: [{ id: "a b", kind: "trade", data: {} }] }), (e) => e.status === 400);
  await assert.rejects(sync(db, "g:1", { changes: [{ id: "t1", kind: "Trade!", data: {} }] }), (e) => e.status === 400);
  await assert.rejects(sync(db, "g:1", { changes: Array.from({ length: MAX_CHANGES + 1 }, (_, i) => ({ id: "t" + i, kind: "trade", data: {} })) }), (e) => e.status === 413);
  await assert.rejects(sync(db, "g:1", { changes: [{ id: "big", kind: "trade", data: { x: "y".repeat(300_000) } }] }), (e) => e.status === 413);
  assert.equal((await sync(db, "g:1", { since: 0 })).items.length, 0);
});

test("Only Google tokens issued to Floe are accepted", async () => {
  const req = (token) => ({ headers: new Map([["Authorization", token ? "Bearer " + token : ""]]) , });
  const r = (h) => ({ headers: { get: (k) => h.get(k) } });
  const exp = Math.floor(Date.now() / 1000) + 600;
  const google = (info, ok = true) => async () => ({ ok, json: async () => info });
  const env = { GOOGLE_CLIENT_ID: "floe-client" };
  assert.equal(await userFromRequest(r(req("tok-a").headers), env, google({ aud: "floe-client", sub: "42", exp })), "g:42");
  assert.equal(await userFromRequest(r(req("tok-b").headers), env, google({ aud: "someone-else", sub: "42", exp })), null);
  assert.equal(await userFromRequest(r(req("tok-c").headers), env, google({}, false)), null);
  assert.equal(await userFromRequest(r(req("").headers), env, google({ aud: "floe-client", sub: "42", exp })), null);
  assert.equal(await userFromRequest(r(req("tok-d").headers), env, google({ aud: "floe-client", exp })), null, "needs a Google account id");
});
