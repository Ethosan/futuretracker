import { test } from "node:test";
import assert from "node:assert/strict";
import { cardFacts, landscape, paintCard } from "../src/app/card.js";

test("trade card uses net P&L and initial risk without including private fields", () => {
  const facts = cardFacts({
    instrument: "MNQ", contract: "MNQH7", dir: "Short", entry: "18200", exit: "18190", stop: "18205",
    contracts: "2", netPnl: 38, account: "Private", notes: "Private",
    chart: "https://example.org/private", date: "2026-10-09",
  }, true);
  assert.deepEqual(facts, {
    symbol: "MNQ", caption: "Demo   ·   Short   ·   2026-10-09",
    entry: 18200, exit: 18190, pnl: "+$38.00", size: "2 contracts", result: "+1.90R",
  });
});

test("backtests and P&L-only trades never imply missing prices or risk", () => {
  const card = cardFacts({ _bt: true, contracts: "1", netPnl: -55, entry: "", exit: "invalid" });
  assert.equal(card.caption, "Backtest");
  assert.equal(card.entry, null);
  assert.equal(card.exit, null);
  assert.equal(card.size, "1 contract");
  assert.equal(card.result, "—");
  assert.equal(card.pnl, "−$55.00");
});

test("break-even is distinct from missing risk", () => {
  const t = { instrument: "MNQ", contracts: 1, netPnl: 0, entry: 100, exit: 100 };
  assert.equal(cardFacts({ ...t, stop: 100 }).result, "—");
  assert.equal(cardFacts({ ...t, stop: 95 }).result, "0.00R");
});

test("landscape thumbnails and all export shapes paint inside their canvas", () => {
  const labels = [];
  let clips = 0;
  const context = new Proxy({
    clip() { clips++; },
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 100 }),
    fillText(text, x, y) { labels.push([text, x, y]); },
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const canvas = { getContext: () => context };
  const previous = globalThis.document;
  try {
    globalThis.document = { createElement: () => canvas };
    const background = landscape(1, 180);
    assert.equal(background.width, 180);
    for (const [width,height] of [[1920,1080],[1080,1080]]) {
      labels.length = clips = 0;
      paintCard({ ...canvas, width, height }, cardFacts({ netPnl: 22 }), {
        background, name: "Trader", shade: 10, wide: width > height,
      });
      assert.equal(clips, width === height ? 3 : 2); // Logo and avatar plus the square mask.
      assert.ok(labels.some(([s]) => s === "+$22.00"));
      assert.ok(labels.every(([,x,y]) => x > 0 && y > 0 && x <= width && y <= height));
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
