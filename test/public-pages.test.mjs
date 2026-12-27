import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const page of ["landing.html", "public/support.html", "public/privacy.html", "public/terms.html"]) {
  test(page + " uses product branding and valid section links", () => {
    const html = readFileSync(page, "utf8");
    const visible = html.replace(/<script\b[^]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ");
    const owner = new URL(html.match(/rel="canonical" href="([^"]+)"/)[1]).hostname.split(".").at(-2);
    assert.ok(!visible.toLowerCase().replace(/\s/g, "").includes(owner));
    assert.doesNotMatch(html, /personal project by|has no server of its own/i);
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(html.includes('id="' + id + '"'), id);
    }
  });
}
