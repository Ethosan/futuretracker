import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("Recorder opens the same report form from both extension surfaces", () => {
  for (const page of ["popup", "review"]) {
    const html = readFileSync("extension/" + page + ".html", "utf8");
    assert.ok(html.includes("https://floejournal.com/support?area=recorder#contact"));
    assert.ok(html.includes("https://floejournal.com/support#extension"));
  }
});

test("support drafts encode user text, omit diagnostics by default and preserve long messages", async () => {
  const nodes = {};
  for (const id of ["#report", "#email-report", "#send-report", "#reply", "#message", "#include", "#manual-copy", "#report-status",
    "#length", ".report-label", "[data-copy]", "[data-diag]"]) {
    nodes[id] = {
      value: "", append() {}, replaceChildren() {}, focus() {}, select() {},
      setAttribute() {}, removeAttribute() {},
      addEventListener(event, handler) { this[event] = handler; },
    };
  }
  const form = nodes["#report"];
  form.elements = { area: { value: "Journal" }, kind: { value: "Report a bug" } };
  const location = { search: "?area=recorder" };
  runInNewContext(readFileSync("public/pages/pages.js", "utf8"), {
    document: { querySelector: key => nodes[key], createElement: () => ({}) },
    matchMedia: () => ({ matches: true }), addEventListener() {},
    navigator: { userAgent: "TestBrowser" }, location, screen: {}, devicePixelRatio: 1, URLSearchParams,
  });
  const submit = () => nodes["#email-report"].click({ preventDefault() {} });
  submit();
  assert.equal(location.href, undefined);
  nodes["#message"].value = "A & B?\n#123";
  submit();
  const url = new URL(location.href);
  assert.equal(url.pathname, "contact@floejournal.com");
  assert.equal(url.searchParams.get("subject"), "Floe Recorder - Report a bug");
  assert.equal(url.searchParams.get("body"), nodes["#message"].value);
  nodes["#include"].checked = true;
  form.input();
  submit();
  assert.match(new URL(location.href).searchParams.get("body"), /TestBrowser/);
  location.href = "";
  nodes["#message"].value = "&".repeat(1200);
  submit();
  assert.equal(location.href, "");
  await nodes["[data-copy]"].click();
  assert.ok(nodes["#manual-copy"].value.includes(nodes["#message"].value));
});
