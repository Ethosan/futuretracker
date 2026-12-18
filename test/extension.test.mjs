import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { runInNewContext } from "node:vm";
import { extensionArchive } from "../scripts/extension.mjs";

test("popup keeps new arrivals out of selections and drops delivered rows", async () => {
  const controls = {};
  const element = () => ({
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(list) {
      this.children = list.children;
    },
  });
  const row = {
    name: "A",
    symbol: "MNQ",
    side: "SHORT",
    qty: 2,
    time: "Exit Dec 17, 4:38 AM EST",
    pnl: -10,
  };
  const pending = { a: row, b: { ...row, name: "B" } };
  let change,
    confirmed = false,
    fail = false;
  const removed = [];
  runInNewContext(
    readFileSync(new URL("../extension/popup.js", import.meta.url), "utf8"),
    {
      document: {
        querySelector: (id) => (controls[id] ??= element()),
        createElement: element,
        createDocumentFragment: element,
      },
      confirm: () => confirmed,
      chrome: {
        tabs: { query: async () => [{ url: "https://example.org/" }] },
        runtime: { getManifest: () => ({ version: "test" }) },
        storage: {
          local: {
            get: async () => ({ ...pending }),
            remove: async (keys) => {
              if (fail) throw Error();
              removed.push(...keys);
              for (const key of keys) delete pending[key];
            },
          },
          onChanged: {
            addListener(fn) {
              change = fn;
            },
          },
        },
      },
    },
  );
  await new Promise(setImmediate);
  const queue = controls["#queue"],
    all = controls["#all"],
    clear = controls["#clear"];
  queue.open = true;
  queue.ontoggle();
  const [box, text] = controls["#rows"].children[0].children;
  assert.match(text, /MNQ SHORT × 2 · -\$10.00/);
  box.checked = true;
  box.onchange();
  assert.equal(all.indeterminate, true);
  await clear.onclick();
  assert.deepEqual(removed, []);
  all.checked = true;
  all.onchange();
  delete pending.a;
  pending.c = { ...row, name: "C" };
  change({}, "local");
  await new Promise(setImmediate);
  assert.equal(all.indeterminate, true);
  assert.equal(controls["#rows"].children[1].children[0].checked, false);
  confirmed = fail = true;
  await clear.onclick();
  assert.equal(controls["#queueError"].hidden, false);
  assert.equal(clear.disabled, false);
  fail = false;
  await clear.onclick();
  assert.deepEqual(removed, ["b"]);
  assert.equal(controls["#pending"].textContent, "1 pending");
  assert.equal(clear.disabled, true);
});

test("watcher pauses for combined accounts and skips stale rows on switch", async () => {
  let listen,
    scan,
    now = 0;
  const output = [];
  const visible = { getClientRects: () => [1], dataset: {} };
  const picker = { ...visible, innerText: "All accounts" };
  const cells = [
    "Exit Dec 17, 4:38 AM EST",
    "MNQ 3 qty",
    "SHORT",
    "-$210.75",
  ].map((innerText) => ({ innerText }));
  const table = {
    ...visible,
    querySelectorAll: (selector) =>
      selector === "thead th"
        ? ["Date / Time", "Symbol", "Dir", "P&L"].map((innerText) => ({
            innerText,
          }))
        : [{ ...visible, cells }],
  };
  runInNewContext(
    readFileSync(new URL("../extension/watch.js", import.meta.url), "utf8"),
    {
      document: {
        querySelectorAll: (selector) =>
          selector === "table" ? [table] : [picker],
        removeEventListener() {},
      },
      Date: { now: () => now },
      clearInterval() {},
      setInterval(fn) {
        scan = fn;
      },
      chrome: {
        runtime: {
          onMessage: {
            addListener(fn) {
              listen = fn;
            },
          },
        },
        storage: {
          local: { set: async (batch) => output.push(...Object.values(batch)) },
        },
      },
    },
  );
  listen("watch", null, () => {});
  async function settle() {
    await scan();
    now += 1500;
    await scan();
  }
  await settle();
  assert.equal(output.length, 0);
  picker.innerText = "Example 50K | abc123";
  await settle();
  await settle();
  assert.deepEqual(
    output.map((r) => r.name),
    ["abc123"],
  );
  picker.innerText = "Example 50K | def456";
  await settle();
  assert.equal(output.length, 1);
  cells[3].innerText = "+$90.00";
  await settle();
  assert.deepEqual(
    output.map((r) => r.name),
    ["abc123", "def456"],
  );
  picker.children = [
    { innerText: "Example · Plan 50K | xyz123" },
    { innerText: "Active" },
  ];
  picker.innerText = "Example · Plan 50K | xyz123 Active";
  cells[3].innerText = "+$5.00";
  await settle();
  assert.equal(output[2].name, "xyz123");
  picker.children.push({ innerText: "Example · Plan 50K | aaa123" });
  cells[3].innerText = "+$6.00";
  await settle();
  assert.equal(output.length, 3);
});

test("extension download is reproducible, unpackable and scoped to the journal", () => {
  const zip = extensionArchive();
  assert.deepEqual(zip, extensionArchive());
  const files = unzipSync(zip);
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting", "storage"]);
  assert.deepEqual(manifest.content_scripts[0].matches, [
    "https://futuretracker.ethantam.dev/*",
  ]);
  assert.deepEqual(
    Object.keys(files).sort(),
    [
      "manifest.json",
      manifest.action.default_popup,
      "popup.js",
      "panel.js",
      manifest.background.service_worker,
      ...Object.values(manifest.icons),
      "explorer.js",
      "watch.js",
      ...manifest.content_scripts[0].js,
    ].sort(),
  );
  for (const [name, data] of Object.entries(files)) {
    assert.deepEqual(
      Buffer.from(data),
      readFileSync(new URL("../extension/" + name, import.meta.url)),
    );
  }
});

test("bridge tests expose only version and count, and delivery requires an acknowledgement", async () => {
  const events = new EventTarget(),
    messages = [],
    removed = [];
  const location = { origin: "https://futuretracker.ethantam.dev" };
  const window = {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    postMessage(data, origin) {
      assert.equal(origin, location.origin);
      messages.push(data);
    },
  };
  const dataset = {};
  const pending = { one: { name: "private", pnl: 10 } };
  let tick;
  const send = (data, origin = location.origin) => {
    events.dispatchEvent(
      Object.assign(new Event("message"), { source: window, origin, data }),
    );
  };
  runInNewContext(
    readFileSync(new URL("../extension/bridge.js", import.meta.url), "utf8"),
    {
      window,
      location,
      URLSearchParams,
      document: { documentElement: { dataset } },
      crypto,
      setTimeout,
      clearTimeout,
      setInterval(fn) {
        tick = fn;
      },
      chrome: {
        runtime: {
          getManifest: () => ({ version: "0.2.0" }),
          onMessage: { addListener() {} },
        },
        storage: {
          local: {
            get: async () => pending,
            remove: async (keys) => removed.push(...keys),
          },
        },
      },
    },
  );
  send({ journalPing: "ignored" }, "https://example.test");
  await tick();
  assert.equal(messages.length, 0);
  send({ journalPing: "check" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(JSON.parse(JSON.stringify(messages)), [
    { journalPong: "check", version: "0.2.0", pending: 1 },
  ]);
  dataset.tradeReceiver = "on";
  const delivered = tick();
  await new Promise((resolve) => setImmediate(resolve));
  const { token, tradeBatch } = messages[1];
  assert.equal(tradeBatch[0].pnl, 10);
  send({ received: "wrong" });
  send({ received: token }, "https://example.test");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(removed.length, 0);
  send({ received: token });
  await delivered;
  assert.deepEqual(removed, ["one"]);
  pending.two = { name: "unsupported" };
  const retry = tick();
  await new Promise((resolve) => setImmediate(resolve));
  send({ partial: messages.at(-1).token, indices: [0] });
  await retry;
  assert.deepEqual(removed, ["one", "one"]);
  delete pending.one;
  const count = messages.length;
  await tick();
  assert.equal(messages.length, count);
});

test("chart plans are scoped to the journal link, short lived and single use", async () => {
  let handler,
    url,
    now = 0;
  const items = {};
  runInNewContext(
    readFileSync(new URL("../extension/draft.js", import.meta.url), "utf8"),
    {
      crypto,
      URL,
      Date: { now: () => now },
      chrome: {
        runtime: {
          onMessage: {
            addListener(fn) {
              handler = fn;
            },
          },
        },
        storage: {
          session: {
            get: async () => items,
            set: async (data) => Object.assign(items, data),
            remove: async (key) => [key].flat().forEach((k) => delete items[k]),
          },
        },
        tabs: { create: async (tab) => (url = tab.url) },
      },
    },
  );
  const send = (message, url) =>
    new Promise((resolve) => handler(message, { url }, resolve));
  const plan = { chartPlan: { entry: "101", dir: "Long" } };
  const chart = "https://www.tradingview.com/chart/";
  await send(plan, "https://tradingview.com.example.org/");
  assert.equal(url, undefined);
  await send(plan, chart);
  const read = () => ({ readPlan: new URL(url).searchParams.get("draft") });
  assert.equal(await send(read(), chart), undefined);
  assert.equal(await send({ readPlan: "other" }, url), null);
  assert.equal(await send(read(), url), plan.chartPlan);
  assert.equal(await send(read(), url), null);
  await send(plan, chart);
  now = 900001;
  assert.equal(await send(read(), url), null);
  assert.deepEqual(items, {});
});
