import test from "node:test";
import assert from "node:assert/strict";
import { firmKey, firmDefault, markFor, firmMark, markTile, logoId, safeImage, GLYPHS, COLORS } from "../src/app/marks.js";

const tfy = { id: "a1", firm: "tradeify", firmName: "Tradeify" };
const tfy2 = { id: "a2", firm: "tradeify", firmName: "Tradeify" };
const other = { id: "a3", firm: "other", firmName: "Apex Trader Funding" };
const png = "data:image/png;base64,iVBORw0KGgo=";

test("firm keys: presets by id, others by name", () => {
  assert.equal(firmKey(tfy), "tradeify");
  assert.equal(firmKey(other), "n-apex-trader-funding");
  assert.equal(firmKey({ firm: "other", firmName: "" }), "n-other");
});

test("every firm gets a real icon and colour, never a letter", () => {
  for (const k of ["tradeify", "pace", "lucid", "personal", "paper", "n-apex-trader-funding", "n-x"]) {
    const d = firmDefault(k);
    assert.ok(GLYPHS[d.glyph], k);
    assert.ok(COLORS[d.color], k);
  }
  assert.deepEqual(firmDefault("n-x"), firmDefault("n-x"));
  assert.ok(!/>[A-Z]</.test(markTile(markFor(other))));
});

test("order: account logo, account icon, firm logo, firm icon, default", () => {
  assert.equal(markFor(tfy).glyph, "bolt");
  const firm = { id: logoId("firm", "tradeify"), image: png, glyph: "", color: "" };
  assert.equal(markFor(tfy, [firm]).image, png);
  assert.equal(markFor(tfy2, [firm]).image, png);
  const acc = { id: logoId("acc", "a1"), glyph: "crown", color: "amber" };
  const m = markFor(tfy, [firm, acc]);
  assert.equal(m.image, "");
  assert.equal(m.glyph, "crown");
  assert.equal(m.color, "amber");
  assert.equal(markFor(tfy2, [firm, acc]).image, png);
  const accImg = { id: logoId("acc", "a1"), image: png };
  assert.equal(markFor(tfy, [{ ...firm, image: "" , glyph: "star" }, accImg]).image, png);
  assert.equal(firmMark("tradeify", [firm]).image, png);
});

test("only shrunk pictures are shown, nothing that loads from the web", () => {
  assert.equal(safeImage(png), png);
  assert.equal(safeImage("https://example.com/x.png"), "");
  assert.equal(safeImage('data:image/svg+xml;base64,PHN2Zz4='), "");
  assert.equal(safeImage('data:image/png;base64,AA" onerror="x'), "");
  assert.equal(markFor(tfy, [{ id: logoId("firm", "tradeify"), image: "https://evil.test/a.png" }]).image, "");
});

test("unknown icon or colour names fall back to the firm's", () => {
  const m = markFor(tfy, [{ id: logoId("acc", "a1"), glyph: "nope", color: "purple" }]);
  assert.equal(m.glyph, "bolt");
  assert.equal(m.color, "green");
});

test("each firm offers six ready-made designs, all valid", async () => {
  const { firmDesigns, STYLES } = await import("../src/app/marks.js");
  for (const k of ["tradeify", "pace", "lucid", "personal", "paper", "n-apex"]) {
    const ds = firmDesigns(k);
    assert.equal(ds.length, 6, k);
    for (const d of ds) {
      assert.ok(GLYPHS[d.glyph] && COLORS[d.color] && STYLES.includes(d.style), k + JSON.stringify(d));
    }
    assert.equal(new Set(ds.map((d) => JSON.stringify(d))).size, 6, k);
  }
  const m = markFor(tfy, [{ id: logoId("firm", "tradeify"), glyph: "bolt", color: "green", style: "dark" }]);
  assert.equal(m.style, "dark");
  assert.match(markTile(m), /class="mark dark"/);
  assert.equal(markFor(tfy, [{ id: logoId("firm", "tradeify"), style: "weird" }]).style, "solid");
});

test("logo upload rules are spelled out", async () => {
  const { LOGO_HINT, LOGO_MAX_MB, LOGO_TYPES, shrinkImage } = await import("../src/app/marks.js");
  assert.match(LOGO_HINT, /PNG, JPG or WebP/);
  assert.match(LOGO_HINT, new RegExp(LOGO_MAX_MB + " MB"));
  assert.equal(LOGO_TYPES, "image/png,image/jpeg,image/webp");
  await assert.rejects(shrinkImage({ type: "image/gif", size: 10 }), /PNG, JPG or WebP/);
  await assert.rejects(shrinkImage({ type: "image/png", size: 6 * 1024 * 1024 }), /over 5 MB/);
});
