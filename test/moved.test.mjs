import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// public/moved.js runs as a plain script; load it into a sandbox with no location, then call its function.
const sandbox = {};
vm.runInNewContext(readFileSync(new URL("../public/moved.js", import.meta.url), "utf8"), sandbox);
const target = sandbox.floeMovedTarget;
const at = (href) => {
  const u = new URL(href);
  return { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash };
};
const store = (items) => ({ getItem: (k) => items[k] ?? null });

test("the old address sends someone with nothing saved to floejournal.com, keeping the page", () => {
  assert.equal(target(at("https://floe.ethantam.dev/"), store({})), "https://floejournal.com/");
  assert.equal(target(at("https://floe.ethantam.dev/?demo"), store({})), "https://floejournal.com/?demo");
  assert.equal(
    target(at("https://floe.ethantam.dev/classic.html?connect=extension#trade-log"), store({})),
    "https://floejournal.com/classic.html?connect=extension#trade-log",
  );
});

test("a journal saved at the old address keeps it there", () => {
  assert.equal(target(at("https://floe.ethantam.dev/"), store({ tj_config: '{"mode":"local"}' })), null);
});

test("blocked storage stays put rather than risk hiding a journal", () => {
  assert.equal(target(at("https://floe.ethantam.dev/"), null), null);
  const throws = { getItem() { throw new Error("SecurityError"); } };
  assert.equal(target(at("https://floe.ethantam.dev/"), throws), null);
});

test("every other address is left alone", () => {
  for (const href of ["https://floejournal.com/", "https://floe-5ag.pages.dev/", "https://futuretracker.ethantam.dev/", "http://localhost:5173/"])
    assert.equal(target(at(href), store({})), null);
});

test("Settings explains the move only at the old address, by where the journal lives", async () => {
  const { movedMessage } = await import("../src/app/moved.js");
  assert.equal(movedMessage("floejournal.com", "local"), null);
  assert.match(movedMessage("floe.ethantam.dev", "local").meta, /Move to Floe cloud/);
  assert.match(movedMessage("floe.ethantam.dev", "google").meta, /same Google account/);
  assert.match(movedMessage("floe.ethantam.dev", "cloud").meta, /same Google account/);
  assert.match(movedMessage("floe.ethantam.dev", "sheet").meta, /Apps Script/);
});
