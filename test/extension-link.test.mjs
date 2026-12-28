import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Vite fills in import.meta.env when it builds; Node has none.
registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (!url.endsWith("/src/google/auth.js")) return result;
    return { ...result, source: String(result.source).replace("import.meta.env.VITE_GOOGLE_CLIENT_ID", "undefined") };
  },
});
const storage = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
globalThis.window ||= {};
globalThis.dispatchEvent ||= () => true;
const { extensionLink, planFill } = await import("../src/app/extension-link.js");
const signedIn = (value, minutes = 50) => JSON.stringify({ value, expires: Date.now() + minutes * 60000 });
const quiet = { interactive: false };

test("the extension's links stay in the app and open the TradeSystem page", () => {
  const site = "https://floejournal.com/app";
  assert.equal(extensionLink(site + "?connect=history#trade-log"), "/app#connections/TradeSystem");
  assert.equal(extensionLink(site + "?connect=extension"), "/app#connections/TradeSystem");
  assert.equal(extensionLink(site + "?connect=other"), null);
  assert.equal(extensionLink(site + "?draft=abc#log-trade"), null, "a draft keeps its key in the address");
});

test("a chart plan fills only the values it has", () => {
  const fill = planFill({ instrument: "MNQ", contracts: "2", dir: "Short", entry: "22000.25", stop: "22010", target: "", exit: "x" });
  assert.deepEqual([fill.instrument, fill.contracts, fill.dir, fill.entry, fill.stop, fill.target, fill.exit], ["MNQ", "2", "Short", "22000.25", "22010", "", ""]);
  assert.equal(planFill({ instrument: "<b>", dir: "Up" }).instrument + planFill({ dir: "Up" }).dir, "");
});

test("a sign-in is shared between tabs and ends in all of them", async () => {
  localStorage.setItem("tj_gtoken", signedIn("first"));
  const a = await import("../src/google/auth.js");
  assert.equal(await a.getToken(quiet), "first");
  localStorage.setItem("tj_gtoken", signedIn("second"));
  a.tokenExpired();
  assert.equal(await a.getToken(quiet), "second", "a refused old token doesn't drop a newer sign-in");
  a.tokenExpired();
  await assert.rejects(a.getToken(quiet), { name: "NeedsSignIn" });
  localStorage.setItem("tj_gtoken", signedIn("old", 0));
  await assert.rejects(a.getToken(quiet), { name: "NeedsSignIn" }, "an hour-old sign-in isn't used");
  localStorage.setItem("tj_gtoken", signedIn("third"));
  a.signOut();
  assert.equal(localStorage.getItem("tj_gtoken"), null);
});
