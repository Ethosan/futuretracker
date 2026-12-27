import test from "node:test";
import assert from "node:assert/strict";
import { FIRM_PRESETS } from "../src/app/presets.js";
import { accountSources, fundedGuide, ruleSources } from "../src/app/ruleSources.js";
import { firmMark, markTile } from "../src/app/marks.js";

test("each offered size has an official plan source, with links scoped to its tier", () => {
  for (const firm of FIRM_PRESETS) for (const plan of firm.plans) {
    for (const row of plan.sizes) {
      assert.match(fundedGuide(plan, row.size), /Funded rules/);
      const links = ruleSources(firm.id, plan.id, row.size);
      assert.ok(links.some(([, href]) => plan.sources.includes(href)), plan.id);
      for (const [, href] of links) {
        assert.equal(new URL(href).protocol, "https:");
        if (href.includes("-account-rules")) assert.ok(href.includes("-" + row.size / 1000 + "k-"));
        if (href.includes("300k-select")) assert.equal(row.size, 300000);
      }
    }
  }
  assert.equal(ruleSources("pace", "pace-standard", 100000)[0][0], "100K rules");
  assert.equal(ruleSources("pace", "pace-standard").length, 4);
  assert.match(accountSources({firm: "ftmo", plan: "ftmo-phase-2", size: 50000}), /FTMO Account 2-Step/);
  assert.equal(accountSources({firm: "other"}), "");
});

test("Tradeify uses its green icon and FundingPips gets its own image fit", () => {
  assert.equal(firmMark("tradeify").web, "/tradeify.png");
  assert.equal(firmMark("tradeify", [{ id: "logo_firm_tradeify", glyph: "star" }]).web, "");
  const image = { ...firmMark("fundingpips"), web: "https://cdn.brandfetch.io/domain/fundingpips.com" };
  assert.match(markTile(image), /data-fit="fundingpips"/);
  assert.doesNotMatch(markTile({ ...image, firmKey: "topstep" }), /data-fit/);
});
