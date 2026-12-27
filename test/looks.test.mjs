import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LOOKS, lookOf, getLook, effectsOn } from "../src/app/looks.js";

const css = readFileSync(new URL("../src/app/looks.css", import.meta.url), "utf8");

test("the original look is the default, and an unknown saved look falls back to it", () => {
  assert.equal(getLook(), "frost");
  assert.equal(effectsOn(), true);
  assert.equal(lookOf("nope").id, "frost");
  assert.equal(lookOf(null).id, "frost");
});

test("every look has a swatch, and every new one has its own tokens", () => {
  for (const { id } of LOOKS) {
    assert.ok(css.includes(`.lk-${id}`), `${id} swatch`);
    if (id !== "frost") assert.ok(css.includes(`:root[data-look="${id}"] {`), `${id} tokens`);
  }
});

const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => ((x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05))(lum(a), lum(b));

test("text and profit colours stay readable on each look's solid panel", () => {
  for (const id of ["ticker", "aurora", "desk", "titanium", "midnight", "editorial"]) {
    const block = css.split(`:root[data-look="${id}"] {`)[1].split("}")[0];
    const get = (k) => block.match(new RegExp(`--${k}: (#[0-9a-f]{6})`))?.[1];
    for (const k of ["text", "text2", "text3", "pos", "neg", "warn"]) if (get(k)) assert.ok(contrast(get(k), get("panel-solid")) >= 4.5, `${id} ${k}`);
  }
});

test("preview looks keep navigation and account controls in the same positions", () => {
  for (const rule of css.split("}")) {
    const [selector, styles] = rule.split("{");
    if (selector.includes("::") || !/data-look="(aurora|ticker|desk)"/.test(selector)) continue;
    if (!/\.(tabbar|tab|fab|f-seg|folder|pin-card)\b/.test(selector)) continue;
    assert.doesNotMatch(styles, /(?:^|;)\s*(?:left|right|bottom|top|margin|padding|height|width|display)\s*:/);
  }
});
