import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/app.css", import.meta.url), "utf8");

// :is() takes the weight of its heaviest entry. An attribute selector inside the long smoked-glass
// lists would lift every control in them above the chosen-state rules, so a chosen account at night
// would look the same as the others.
test("smoked-glass control lists hold no attribute selectors", () => {
  const lists = [...css.matchAll(/:root\[data-bg\]\[data-(?:bg-tone="dark"|theme="dark")\]:not\(#_\) :is\(([^)]*\.icon-btn[^)]*)\)/g)];
  assert.ok(lists.length >= 2, "found the smoked-glass control lists");
  for (const [, list] of lists) assert.doesNotMatch(list, /\[/, list);
});

test("chosen chips have their own style on smoked glass", () => {
  assert.match(css, /:is\(\.chip, \.chip-btn\)\[aria-pressed="true"\][^{]*\{[^}]*background: var\(--text\)/);
});

test("over a picture the month total sits inside the glass with room on both sides", () => {
  assert.match(css, /:root\[data-bg\]:not\(#_\) \.f-hero \{ padding: 20px 20px 0;/);
  assert.match(css, /:root\[data-bg\]\[data-look="editorial"\]:not\(#_\) :is\(\.panel, \.money-strip, \.t-head\) \{ padding-left: 16px; padding-right: 16px; \}/);
});

test("the Midnight look over a picture uses smoked glass, like the night picture", () => {
  const smoked = css.match(/:root\[data-bg\]\[data-bg-tone="dark"\]:not\(#_\), :root\[data-bg\]\[data-theme="dark"\]:not\(#_\)([^{]*)\{/g) || [];
  assert.ok(smoked.length >= 3);
  for (const s of smoked) assert.match(s, /data-look="midnight"/, s);
});

test("account tiles over a picture keep room inside their glass", () => {
  assert.match(css, /:root\[data-bg\]:not\(#_\) \.tiles \.tile \{ padding: 10px 12px; border-radius: 14px;/);
  assert.match(css, /:root\[data-bg\]\[data-look="editorial"\]:not\(#_\) \{ --radius: 18px;/);
});

test("Home groups get air and the hero is centred, without overriding each look", () => {
  const css = readFileSync(new URL("../src/app/app.css", import.meta.url), "utf8");
  assert.match(css, /:root:not\(\[data-look="ticker"\]\) \.main > section\[data-screen="home"\] > :is\(\.panel, \.card\.install\) \{ margin-top: 28px; \}/);
  // Must out-rank the general `.main .panel` gap (0,2,0): this selector is (0,5,1).
  assert.match(css, /\.main \.panel[^{]*\{ margin-top: 20px/);
  assert.match(css, /:not\(\[data-look="desk"\]\):not\(\[data-look="editorial"\]\):not\(\[data-look="ticker"\]\) :where\(section\[data-screen="home"\]\) \.f-hero \{ text-align: center;/);
  const js = readFileSync(new URL("../src/app/views/home.js", import.meta.url), "utf8");
  assert.match(js, /root\.dataset\.screen = "home"/);
});
