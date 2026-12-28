// Hardening: cloud quota and request limits, screenshot checks, and what a backup may restore.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { sync, SyncError } from "../functions/_lib/sync-core.js";
import { onRequestPost, MAX_BODY_BYTES } from "../functions/api/sync.js";
import { pageChanges } from "../src/stores/cloud.js";
import { sniffImageType, cleanImage, exifOrientation } from "../src/image-bytes.js";
import { restorableRecords } from "../src/app/model.js";

function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_floe.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => db.prepare(sql).run(...args),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); } };
}
const change = (id, data = { note: "x" }) => ({ id, kind: "trade", data });

test("One person's cloud journal stops at its item and size quota, and deleting still works", async () => {
  const db = d1();
  const limits = { maxItems: 3, maxBytes: 1000 };
  await sync(db, "g:1", { changes: [change("a"), change("b")] }, 1, limits);
  await assert.rejects(sync(db, "g:1", { changes: [change("c"), change("d")] }, 2, limits), (e) => e instanceof SyncError && e.status === 507);
  // Nothing from the refused request was written.
  assert.equal((await sync(db, "g:1", { since: 0 }, 3, limits)).items.length, 2);
  // Someone else's journal has its own quota.
  await sync(db, "g:2", { changes: [change("a"), change("b"), change("c")] }, 4, limits);
  // Bytes count too, and a deletion is always allowed so a full journal can be trimmed.
  await assert.rejects(sync(db, "g:1", { changes: [change("big", { note: "y".repeat(1200) })] }, 5, limits), (e) => e.status === 507);
  await sync(db, "g:1", { changes: [{ id: "a", kind: "trade", deleted: true }] }, 6, limits);
  await sync(db, "g:1", { changes: [change("c")] }, 7, limits);
});

test("Sync takes ids and kinds only as plain strings", async () => {
  const db = d1();
  for (const bad of [{ id: ["a"], kind: "trade" }, { id: "a", kind: ["trade"] }, { id: "a\"><b>", kind: "trade" }, { id: "a", kind: "Trade;DROP" }, "a", null])
    await assert.rejects(sync(db, "g:1", { changes: [bad] }), (e) => e.status === 400, JSON.stringify(bad));
});

test("The sync endpoint refuses oversized and non-object bodies after checking who's calling", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ aud: "827053407069-8kqvukftrtufd4q7scst7bonnuo08qan.apps.googleusercontent.com", sub: "42", exp: String(Math.floor(Date.now() / 1000) + 600) }));
  try {
    const env = { DB: d1() };
    const post = (body, headers = {}) =>
      onRequestPost({ env, request: new Request("https://floejournal.com/api/sync", { method: "POST", body, headers: { "Content-Type": "application/json", Authorization: "Bearer tok-" + Math.random(), ...headers } }) });
    assert.equal((await post("{}")).status, 200);
    assert.equal((await post("[]")).status, 400);
    assert.equal((await post("nope")).status, 400);
    assert.equal((await post("{}", { "Content-Length": String(MAX_BODY_BYTES + 1) })).status, 413);
    assert.equal((await post(JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES) }))).status, 413);
    globalThis.fetch = async () => new Response("{}", { status: 400 });
    assert.equal((await post("{}")).status, 401);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Uploads are paged under the server's count and size limits", () => {
  const small = Array.from({ length: 900 }, (_, i) => ({ id: "t" + i }));
  assert.deepEqual(pageChanges(small).map((p) => p.length), [400, 400, 100]);
  const heavy = Array.from({ length: 5 }, (_, i) => ({ id: "l" + i, data: "x".repeat(300) }));
  const pages = pageChanges(heavy, 400, 700);
  assert.deepEqual(pages.map((p) => p.length), [2, 2, 1]);
  assert.deepEqual(pageChanges([]), [[]]);
});

// --- Screenshots -------------------------------------------------------------------------------
const bytes = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));
const be16 = (n) => [(n >> 8) & 255, n & 255];
const be32 = (n) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const le32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const has = (b, text) => Buffer.from(b).includes(Buffer.from(text, "latin1"));

// A JPEG whose EXIF says "rotate 90°" and carries a GPS block, plus an XMP packet and a comment.
function photoJpeg() {
  const tiff = ["MM", [0, 42], be32(8), be16(2), be16(0x0112), be16(3), be32(1), be16(6), [0, 0], be16(0x8825), be16(4), be32(1), be32(38), be32(0), "GPS 1.3521N 103.8198E"];
  const exif = bytes("Exif\0\0", ...tiff);
  const xmp = bytes("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>GPSLatitude</x:xmpmeta>");
  const seg = (m, payload) => bytes([0xff, m], be16(payload.length + 2), [...payload]);
  return bytes([0xff, 0xd8], [...seg(0xe0, bytes("JFIF\0", [1, 1, 0, 0, 1, 0, 1, 0, 0]))], [...seg(0xe1, exif)], [...seg(0xe1, xmp)], [...seg(0xfe, bytes("shot at home"))], [...seg(0xdb, bytes([0, ...Array(64).fill(1)]))], [0xff, 0xda], be16(8), [1, 1, 0, 0, 63, 0], [0x12, 0x34, 0xff, 0x00, 0x56], [0xff, 0xd9]);
}

test("Screenshots are typed by their bytes, not their name", () => {
  assert.equal(sniffImageType(photoJpeg()), "image/jpeg");
  assert.equal(sniffImageType(bytes([0x89], "PNG\r\n", [0x1a], "\n")), "image/png");
  assert.equal(sniffImageType(bytes("GIF89a")), "image/gif");
  assert.equal(sniffImageType(bytes("RIFF", le32(4), "WEBP")), "image/webp");
  // An HTML page or a script renamed to chart.png is not a picture.
  assert.equal(sniffImageType(bytes("<svg onload=alert(1)>")), null);
  assert.equal(cleanImage(bytes("<html><script>alert(1)</script>")), null);
});

test("JPEG photos lose GPS, XMP and comments but keep their orientation and image data", () => {
  const src = photoJpeg();
  assert.ok(has(src, "GPS") && has(src, "shot at home"));
  const { type, bytes: out } = cleanImage(src);
  assert.equal(type, "image/jpeg");
  assert.ok(!has(out, "GPS") && !has(out, "xmpmeta") && !has(out, "shot at home"));
  assert.ok(has(out, "JFIF"));
  assert.deepEqual([...out.subarray(-7)], [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);
  // Orientation survives in a fresh EXIF block holding nothing else.
  const app1 = out.indexOf(0xe1, 2);
  assert.equal(exifOrientation(out.subarray(app1 + 3, app1 + 1 + ((out[app1 + 1] << 8) | out[app1 + 2]))), 6);
  // A cut-off file is refused rather than passed through.
  assert.equal(cleanImage(src.subarray(0, 30)), null);
});

test("PNG and WebP screenshots lose their text, EXIF and XMP", () => {
  const chunk = (type, data) => bytes(be32(data.length), type, [...data], [0, 0, 0, 0]);
  const png = bytes([0x89], "PNG\r\n", [0x1a], "\n", [...chunk("IHDR", bytes(Array(13).fill(1)))], [...chunk("tEXt", bytes("Author\0Jane at 12 Home Rd"))], [...chunk("eXIf", bytes("MM GPS"))], [...chunk("IDAT", bytes([7, 7, 7]))], [...chunk("IEND", bytes())]);
  const cleanPng = cleanImage(png).bytes;
  assert.ok(!has(cleanPng, "Jane") && !has(cleanPng, "GPS") && has(cleanPng, "IDAT") && has(cleanPng, "IEND"));

  const wchunk = (type, data) => bytes(type, le32(data.length), [...data], data.length & 1 ? [0] : []);
  const body = [...wchunk("VP8X", bytes([0x0c, 0, 0, 0, 1, 0, 0, 1, 0, 0])), ...wchunk("VP8 ", bytes([9, 9, 9, 9])), ...wchunk("EXIF", bytes("MM GPS 1.35N")), ...wchunk("XMP ", bytes("<x>GPSLatitude</x>"))];
  const webp = bytes("RIFF", le32(body.length + 4), "WEBP", body);
  const cleanWebp = cleanImage(webp).bytes;
  assert.ok(!has(cleanWebp, "GPS") && has(cleanWebp, "VP8 "));
  assert.equal(cleanWebp[20] & 0x0c, 0); // EXIF/XMP flags cleared
  assert.equal(cleanWebp[4] | (cleanWebp[5] << 8) | (cleanWebp[6] << 16), cleanWebp.length - 8); // RIFF size matches
});

// --- Backups -----------------------------------------------------------------------------------
test("A backup restores only Floe's own kinds of record, with ids Floe could have made", () => {
  const good = [
    { id: "acc_lq2x9k3abc", kind: "account", name: "Topstep 50K" },
    { id: "txn_lq2x9k3def", kind: "txn", accountId: "acc_lq2x9k3abc", amount: 500 },
    { id: "settings", kind: "settings" },
  ];
  const bad = [
    { id: '"><img src=x onerror=alert(1)>', kind: "account" },
    { id: "txn_1", kind: "txn", accountId: "a\" onmouseover=\"x" },
    { id: "acc_2", kind: "admin" },
    { id: 7, kind: "account" },
    ["acc_3", "account"],
    null,
  ];
  assert.deepEqual(restorableRecords({ records: [...good, ...bad] }), good);
  assert.deepEqual(restorableRecords({ records: "nope" }), []);
  assert.deepEqual(restorableRecords(null), []);
});
