import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { sync, SyncError, MAX_CHANGES } from "../functions/_lib/sync-core.js";
import { userFromRequest } from "../functions/_lib/auth.js";
import { GOOGLE_SCOPES } from "../src/constants.js";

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

test("The sign-in the app asks for gives the server an account id", async () => {
  // Like Google's tokeninfo: "sub" comes back only when the token was granted "openid".
  const tokeninfo = (scope) => async () => ({ ok: true, json: async () => ({ aud: "floe-client", scope, exp: Math.floor(Date.now() / 1000) + 600, ...(scope.split(" ").includes("openid") ? { sub: "42" } : {}) }) });
  const ask = (token, scope) => userFromRequest({ headers: { get: () => "Bearer " + token } }, { GOOGLE_CLIENT_ID: "floe-client" }, tokeninfo(scope));
  assert.equal(await ask("scope-old", "https://www.googleapis.com/auth/drive.file"), null);
  assert.equal(await ask("scope-app", GOOGLE_SCOPES), "g:42");
  assert.ok(GOOGLE_SCOPES.split(" ").includes("https://www.googleapis.com/auth/drive.file"), "still reaches the person's sheet");
});

// The app side against the real server logic, through a fake fetch.
import { cloudApi, cloudStore, cloudMeta } from "../src/stores/cloud.js";
function server(userFor = () => "g:1") {
  const db = d1();
  let clock = 1000;
  const fetch = async (url, init) => {
    const user = userFor(init.headers.Authorization);
    if (!user) return { ok: false, status: 401, json: async () => ({ error: "Sign in" }) };
    try {
      const out = await sync(db, user, JSON.parse(init.body), (clock += 10));
      return { ok: true, status: 200, json: async () => out };
    } catch (e) {
      return { ok: false, status: e.status || 500, json: async () => ({ error: e.message }) };
    }
  };
  return { db, fetch };
}

test("The app's cloud store saves, edits and deletes trades", async () => {
  const { fetch } = server();
  const api = cloudApi({ getToken: async () => "tok", fetch });
  const store = cloudStore(api);
  await store.append({ id: "t1", date: "2026-12-26", instrument: "MES", netPnl: "120" });
  await store.appendMany([{ id: "t2", date: "2026-12-26", instrument: "MNQ", netPnl: "-40" }]);
  await store.update({ id: "t1", date: "2026-12-26", instrument: "MES", netPnl: "150" });
  await store.remove("t2");
  const trades = await store.loadTrades();
  assert.deepEqual(trades.map((t) => t.id), ["t1"]);
  assert.equal(String(trades[0].netPnl), "150");
});

test("Accounts and other records sync through the cloud meta store", async () => {
  const { fetch } = server();
  const meta = cloudMeta(cloudApi({ getToken: async () => "tok", fetch }));
  await meta.save([{ id: "acc_1", kind: "account", firm: "tradeify", updatedAt: "2026-12-27T01:00:00Z" }, { id: "txn_1", kind: "txn", amount: 99, updatedAt: "2026-12-27T01:00:00Z" }]);
  await meta.save([{ id: "txn_1", kind: "txn", deleted: true, updatedAt: "2026-12-27T02:00:00Z" }]);
  const recs = await meta.load();
  assert.equal(recs.find((r) => r.id === "acc_1").firm, "tradeify");
  assert.equal(recs.find((r) => r.id === "txn_1").deleted, true);
  assert.ok(!recs.some((r) => r.kind === "trade"));
});

test("A big move goes up in pages under the server's limit", async () => {
  const { fetch } = server();
  const api = cloudApi({ getToken: async () => "tok", fetch });
  const many = Array.from({ length: 1200 }, (_, i) => ({ id: "t" + i, kind: "trade", data: { id: "t" + i } }));
  await api.sync(many);
  assert.equal((await api.sync([], 0)).items.length, 1200);
});

test("An expired sign-in asks Google again once, then says to sign in", async () => {
  let expired = 0;
  const { fetch } = server(() => null);
  const api = cloudApi({ getToken: async () => "old", fetch, onExpired: () => expired++ });
  await assert.rejects(api.sync([], 0), (e) => e.name === "NeedsSignIn");
  assert.equal(expired, 2);
});

import { offlineStore, NetworkError } from "../src/stores/offline.js";
import { cloudAvailable } from "../src/stores/cloud.js";
const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test("Every item comes back, past one page of answers", async () => {
  const { fetch } = server();
  const api = cloudApi({ getToken: async () => "tok", fetch });
  await api.sync(Array.from({ length: 5200 }, (_, i) => ({ id: "t" + i, kind: "trade", data: { id: "t" + i } })));
  const { items } = await api.sync([], 0);
  assert.equal(items.length, 5200);
  assert.equal(new Set(items.map((i) => i.id)).size, 5200);
});

test("A dropped connection, a server error or a strange answer keeps the trade for later", async () => {
  for (const broken of [
    async () => { throw new TypeError("Failed to fetch"); },
    async () => ({ ok: false, status: 503, json: async () => ({}) }),
    async () => ({ ok: false, status: 429, json: async () => ({}) }),
    async () => ({ ok: false, status: 404, json: async () => { throw new SyntaxError("html"); } }),
    async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("captive page"); } }),
  ]) {
    const api = cloudApi({ getToken: async () => "tok", fetch: broken });
    await assert.rejects(api.sync([{ id: "t1", kind: "trade", data: {} }]), (e) => e instanceof NetworkError);
  }
  // Through the app's outbox: queued while broken, sent once the connection is back.
  let up = false;
  const { fetch } = server();
  const flaky = (...a) => (up ? fetch(...a) : Promise.reject(new TypeError("Failed to fetch")));
  const store = offlineStore(cloudStore(cloudApi({ getToken: async () => "tok", fetch: flaky })), { storage: memStorage() });
  const r = await store.append({ id: "t1", date: "2026-12-27", instrument: "MES", netPnl: "50" });
  assert.equal(r.status, "queued");
  assert.equal(store.outbox.size(), 1);
  up = true;
  const trades = await store.loadTrades();
  assert.equal(store.outbox.size(), 0);
  assert.deepEqual(trades.map((t) => t.id), ["t1"]);
});

test("Floe cloud is offered only where its server runs", () => {
  assert.equal(cloudAvailable("floejournal.com"), true);
  assert.equal(cloudAvailable("floe.ethantam.dev"), false); // retired: redirects to floejournal.com
  assert.equal(cloudAvailable("www.floejournal.com"), false); // redirected to the apex before the app loads
  assert.equal(cloudAvailable("floe-5ag.pages.dev"), true);
  assert.equal(cloudAvailable("journal.example.org"), false);
  assert.equal(cloudAvailable("futuretracker.netlify.app"), false);
});
