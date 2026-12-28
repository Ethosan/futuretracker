import test from "node:test";
import assert from "node:assert/strict";
import { FIRM_PRESETS } from "../src/app/presets.js";
import { rulesFromPreset } from "../src/app/model.js";
import { accountSources, fundedGuide, fundedPoints, ruleSources } from "../src/app/ruleSources.js";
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

const guides = FIRM_PRESETS.flatMap((firm) => firm.plans.flatMap((plan) => plan.sizes.filter((s) => s.funded).map((s) => ({ plan, size: s, html: fundedGuide(plan, s.size) }))));

test("funded guides read as plain sentences, and none of a plan's rules go missing", () => {
  const words = (t) => t.replace(/[\s.]/g, "");
  for (const { plan, size, html } of guides) {
    const rules = size.funded.rules || "";
    assert.doesNotMatch(rules, /min\(|[<>]=|\[\d|payout 1\/2\/3|\b(?:DLL|MLL|EOD|DD)\b/, plan.id);
    const items = fundedPoints(rules).flatMap(([, list]) => list);
    assert.equal(words(items.join("")).length, words(rules).length, `${plan.id} ${size.size}`);
    for (const item of items) assert.ok(rules.includes(item), item);
    assert.equal(html.match(/<li>/g)?.length || 0, items.length, plan.id);
  }
});

test("Pace Labs drops carry their published figures and a drawdown that never locks", () => {
  const drop = (id, size) => rulesFromPreset("pace", id, size);
  const one = drop("pace-labs-drop-001", 10000), two = drop("pace-labs-drop-002", 25000);
  assert.deepEqual([one.price, one.eval.target, one.eval.dd, one.eval.dll, one.funded.dd, one.funded.dll], [199, 1000, 1000, 600, 1000, 600]);
  assert.deepEqual([two.price, two.eval.target, two.eval.dd, two.eval.dll, two.funded.dd, two.funded.dll], [299, 2500, 2500, 1500, 2500, 1500]);
  for (const r of [one, two]) {
    assert.equal(r.eval.lockFloor, null);
    assert.equal(r.funded.lockFloor, null);
    // The share rises in steps the firm doesn't fully explain, so Floe must not work out a payout from it.
    assert.equal(r.funded.reviewPayout, true);
  }
  assert.equal(rulesFromPreset("pace", "pace-standard", 50000).funded.lockFloor, 50100);
  const guide = fundedGuide(FIRM_PRESETS.find((f) => f.id === "pace").plans.find((p) => p.id === "pace-labs-drop-001"), 10000);
  assert.match(guide, /35% to 100%/);
  assert.match(guide, /75% from \$2,000/);
  assert.deepEqual(ruleSources("pace", "pace-labs-drop-001", 10000).map(([label]) => label), ["Labs rules", "Labs drops"]);
});
