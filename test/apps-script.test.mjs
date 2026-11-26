import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { MIN_KEY_LENGTH, checkAuth, keyParam, makeKey } from "../src/stores/apps-script.js";

const KEY = "correct-horse-battery-staple-9"; // 30 characters, so it passes the 24 minimum

// A fake of CacheService's script cache (a Map, shared across calls when you pass the same one).
const fakeCache = () => {
  const m = new Map();
  return { get: (k) => m.get(k) ?? null, put: (k, v) => m.set(k, v) };
};

// Runs the real Apps Script file against a fake sheet, so the key check is tested as shipped.
function run(params, { key = KEY, rows = [["id"]], cache = fakeCache() } = {}) {
  const calls = { cleared: 0, appended: [] };
  const sheet = {
    clearContents: () => calls.cleared++,
    appendRow: (r) => calls.appended.push(r),
    getDataRange: () => ({ getDisplayValues: () => rows, getValues: () => rows }),
  };
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => key }) },
    CacheService: { getScriptCache: () => cache },
    Number,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, getSheets: () => [sheet] }) },
    ContentService: {
      MimeType: { JAVASCRIPT: "js" },
      createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }),
    },
    decodeURIComponent,
    JSON,
    String,
    Math,
  };
  vm.runInNewContext(readFileSync(new URL("../src/apps-script.gs", import.meta.url), "utf8"), ctx);
  const res = vm.runInContext("doGet", ctx)({ parameter: { callback: "cb", ...params } });
  return { text: res.text, calls };
}

test("no key: refused before the sheet is touched", () => {
  const { text, calls } = run({ payload: encodeURIComponent(JSON.stringify({ action: "setup", headers: ["id"] })) });
  assert.match(text, /unauthorized/);
  assert.equal(calls.cleared, 0);
});

test("wrong key is refused, even a prefix of the real one", () => {
  assert.match(run({ key: KEY.slice(0, -1) }).text, /unauthorized/);
  assert.match(run({ key: "nope" }).text, /unauthorized/);
});

test("script with no KEY property is closed, not open", () => {
  assert.match(run({ key: "" }, { key: null }).text, /unauthorized/);
});

test("right key reads the sheet", () => {
  assert.match(run({ key: KEY }).text, /values/);
});

test("right key but a broken payload gives bad_request, not an exception", () => {
  assert.match(run({ key: KEY, payload: "%7Bnot-json" }).text, /bad_request/);
});

test("keyParam and checkAuth", () => {
  assert.equal(keyParam(""), "");
  assert.equal(keyParam("a b"), "&key=a%20b");
  assert.throws(() => checkAuth({ status: "unauthorized" }), /shared key/);
  assert.deepEqual(checkAuth({ status: "ok" }), { status: "ok" });
});

test("a KEY shorter than 24 characters is refused, even when the app sends it", () => {
  const short = "s3cret";
  assert.ok(short.length < MIN_KEY_LENGTH);
  assert.match(run({ key: short }, { key: short }).text, /weak_key/);
});

test("20 wrong keys lock the script for everyone, the 21st try fails even with the right key", () => {
  const cache = fakeCache();
  for (let i = 0; i < 19; i++) assert.match(run({ key: "wrong" + i }, { cache }).text, /unauthorized/);
  assert.match(run({ key: KEY }, { cache }).text, /values/, "19 wrong keys do not lock it yet");
  assert.match(run({ key: "wrong-19" }, { cache }).text, /unauthorized/);
  assert.match(run({ key: KEY }, { cache }).text, /locked/);
  assert.doesNotMatch(run({ key: KEY }, { cache }).text, /values/);
});

test("makeKey: long enough and different every time", () => {
  const a = makeKey(), b = makeKey();
  assert.ok(a.length >= MIN_KEY_LENGTH);
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9]+$/);
});

test("checkAuth explains a weak key and a lockout", () => {
  assert.throws(() => checkAuth({ status: "weak_key" }), /shorter than 24/);
  assert.throws(() => checkAuth({ status: "locked" }), /15 minutes/);
});
