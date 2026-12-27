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

test("New Year planner covers 2027 once with one row per calendar week", () => {
  const csv = readFileSync("public/floe-2027-review.csv", "utf8").trim().split(/\r?\n/);
  const columns = csv.shift().split(",").length;
  let day = Date.UTC(2027, 0, 1);
  for (const line of csv) {
    const row = line.split(",");
    assert.equal(row.length, columns);
    assert.equal(Date.parse(row[0]), day);
    const end = Date.parse(row[1]);
    assert.ok(end >= day && end - day < 7 * 86400000);
    day = end + 86400000;
  }
  assert.equal(day, Date.UTC(2028, 0, 1));
});
