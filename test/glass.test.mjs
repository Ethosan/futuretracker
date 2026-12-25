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
