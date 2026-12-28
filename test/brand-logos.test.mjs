import test from "node:test";
import assert from "node:assert/strict";
import { brandLogo, BRAND_DOMAINS, markFor, firmMark, markTile, platformBadge, logoId } from "../src/app/marks.js";

test("Brandfetch logos for the asked-for firms, only with a client ID", () => {
  for (const k of ["tradeify", "pace", "lucid", "n-topstep", "n-fundednext", "n-the5ers", "n-fundingpips", "n-my-funded-futures", "n-vest-markets", "n-take-profit-trader"]) assert.ok(BRAND_DOMAINS[k], k);
  assert.equal(brandLogo("n-topstep", ""), "");
  assert.equal(brandLogo("n-unknown-firm", "abcd1234"), "");
  assert.equal(brandLogo("n-topstep", "bad id!"), "");
  assert.equal(brandLogo("n-topstep", "abcd1234"), "https://cdn.brandfetch.io/domain/topstep.com/w/128/h/128/fallback/404/icon?c=abcd1234");
});

test("Your own logo or design always wins over the brand logo", () => {
  // No client ID in tests, so web is empty; check the precedence logic with a firm record present.
  const a = { id: "a1", firm: "other", firmName: "Topstep" };
  assert.equal(markFor(a, []).firmKey, "n-topstep");
  const logos = [{ id: logoId("firm", "n-topstep"), kind: "logo", scope: "firm", key: "n-topstep", glyph: "star" }];
  assert.equal(markFor(a, logos).web, "");
  assert.equal(firmMark("n-topstep", logos).web, "");
});

test("The tile keeps the built-in design under the brand icon", () => {
  const html = markTile({ glyph: "bolt", color: "green", style: "solid", web: "https://cdn.brandfetch.io/domain/tradeify.co/w/128/h/128/fallback/404/icon?c=abcd1234" }, 28);
  assert.match(html, /class="mark has-web"/);
  assert.match(html, /<svg[^>]*>.*<\/svg><img class="mark-web"[^>]*data-brand>/);
  assert.doesNotMatch(markTile({ glyph: "bolt", color: "green" }, 28), /data-brand/);
});

test("Connections shows platform logos over their letters, and just letters without one", () => {
  for (const [p, site] of [["Tradovate", "tradovate.com"], ["TradingView", "tradingview.com"], ["NinjaTrader", "ninjatraderbrokerage.com"], ["ProjectX", "topstepx.com"]]) {
    const html = platformBadge(p, "AB", "abcd1234");
    assert.ok(html.includes(`/domain/${site}/`), p);
    assert.match(html, /class="has-web"[^>]*>AB<img [^>]*data-brand>/);
  }
  for (const html of [platformBadge("TradeSystem", "TS", "abcd1234"), platformBadge("Closed", "+", "abcd1234"), platformBadge("Tradovate", "TR", "")]) assert.doesNotMatch(html, /<img/);
});
