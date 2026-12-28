// The prop firm rule checker (scripts/check-rules.mjs) and the public rule pages (scripts/rule-pages.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageText, ruleUrls, compare } from "../scripts/check-rules.mjs";
import { rulePages, planChecked } from "../scripts/rule-pages.mjs";
import { FIRM_PRESETS } from "../src/app/presets.js";

test("pageText keeps the words and drops markup, scripts and lines that change by themselves", () => {
  const text = pageText(`<html><head><title>x</title></head><body><script>var a=1</script>
    <h1>Max&nbsp;loss</h1><p>Trails &amp; locks at <b>$50,000</b></p><p>Updated 3 days ago</p><p>© 2026 Firm</p></body></html>`);
  assert.equal(text, "Max loss\nTrails & locks at\n$50,000");
});

test("every plan source and firm guide is checked, under its own firm", () => {
  const urls = ruleUrls();
  for (const firm of FIRM_PRESETS) for (const plan of firm.plans) for (const u of plan.sources) assert.equal(urls.get(u), firm.id, u);
  assert.ok(urls.size >= 60);
});

test("the recorded copy covers every page the rules come from", () => {
  const saved = JSON.parse(readFileSync("data/rule-sources.json", "utf8"));
  for (const [url] of ruleUrls()) assert.ok(saved[url], "not recorded: " + url);
});

test("compare: a changed page fails and keeps the old record until --update; a blocked page is only listed", () => {
  const saved = { "https://a": { firm: "f", hash: "old", checked: "2026-01-01" }, "https://b": { firm: "f", hash: "keep", checked: "2026-01-01" } };
  const results = [
    { url: "https://a", firm: "f", text: "new rules" },
    { url: "https://b", firm: "f", error: "HTTP 403" },
    { url: "https://c", firm: "f", error: "HTTP 404", gone: true },
    { url: "https://d", firm: "f", text: "first look" },
  ];
  const r = compare(saved, results, "2026-12-28");
  assert.deepEqual(r.changed.map((x) => x.url), ["https://a"]);
  assert.deepEqual(r.blocked.map((x) => x.url), ["https://b"]);
  assert.deepEqual(r.gone.map((x) => x.url), ["https://c"]);
  assert.deepEqual(r.added.map((x) => x.url), ["https://d"]);
  assert.equal(r.next["https://a"].hash, "old");
  assert.equal(r.next["https://b"].hash, "keep");
  const u = compare(saved, results, "2026-12-28", true);
  assert.notEqual(u.next["https://a"].hash, "old");
  assert.equal(u.next["https://a"].checked, "2026-12-28");
  // The same text gives the same record, so a quiet week passes.
  const again = compare(u.next, [results[0]], "2027-01-04");
  assert.equal(again.changed.length, 0);
});

test("one rule page per firm, plus the index, each with its canonical address", () => {
  const pages = rulePages();
  assert.deepEqual(pages.map((p) => p.path), ["/rules/", ...FIRM_PRESETS.map((f) => "/rules/" + f.id)]);
  // Cloudflare Pages serves a folder's index.html at /rules/, and no longer serves rules.html once rules/ exists.
  assert.equal(pages[0].file, "rules/index.html");
  for (const p of pages) {
    if (p !== pages[0]) assert.equal(p.file, p.path.slice(1) + ".html");
    assert.match(p.html, new RegExp(`<link rel="canonical" href="https://floejournal.com${p.path}">`));
  }
});

test("each firm page shows every plan, links each plan's official sources and says when it was checked", () => {
  for (const firm of FIRM_PRESETS) {
    const html = rulePages().find((p) => p.path === "/rules/" + firm.id).html;
    for (const plan of firm.plans) {
      assert.ok(html.includes(`id="${plan.id}"`), plan.id);
      for (const u of plan.sources) assert.ok(html.includes(`href="${u.replace(/&/g, "&amp;")}"`), u);
    }
    assert.match(html, /Checked against .+'s own pages on \d+ \w+ 20\d\d\./);
  }
  assert.ok(FIRM_PRESETS.every((f) => f.plans.every((p) => /^\d{4}-\d\d-\d\d$/.test(planChecked(p)))));
});

test("rule pages explain the words, leave prices out and run no script but the shared one", () => {
  const index = rulePages()[0].html;
  for (const word of ["Profit target", "End-of-day max loss", "Intraday max loss", "Daily loss limit", "Best day cap"]) assert.ok(index.includes(word), word);
  for (const p of rulePages()) {
    assert.doesNotMatch(p.html, /\bprice\b.*\$\d/i, p.path);
    for (const tag of p.html.match(/<script\b[^>]*>/g)) assert.match(tag, /application\/ld\+json|src="\/pages\/pages\.js"/, p.path);
    assert.match(p.html, /<img [^>]*alt="Floe logo"/);
  }
});

test("rules come only from the firms: no third-party figures, so Lucid has no prices", () => {
  const src = readFileSync("src/app/presets.js", "utf8");
  assert.doesNotMatch(src, /third[- ]party/i);
  const lucid = FIRM_PRESETS.find((f) => f.id === "lucid");
  for (const plan of lucid.plans) for (const s of plan.sizes) assert.equal(s.price ?? null, null, plan.id);
});

test("the sitemap lists every rule page", () => {
  const map = readFileSync("public/sitemap.xml", "utf8");
  for (const p of rulePages()) assert.ok(map.includes(`<loc>https://floejournal.com${p.path}</loc>`), p.path);
});
