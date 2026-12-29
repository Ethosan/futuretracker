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
  const pending = {
    a: row,
    b: { ...row, name: "B" },
    autoCapture: { name: "A" },
  };
  let change,
    confirmed = false,
    fail = false;
  const removed = [];
  runInNewContext(
    readFileSync(new URL("../extension/popup.js", import.meta.url), "utf8"),
    {
      floeFolder: { read: async () => undefined },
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
          selector === "table"
            ? [table]
            : selector.startsWith("select")
              ? [picker]
              : [],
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
  const watch = (watch) => listen({ watch }, null, () => {});
  watch("abc123");
  assert.equal(scan, undefined);
  async function settle() {
    await scan();
    now += 1500;
    await scan();
  }
  assert.equal(output.length, 0);
  picker.innerText = "Example 50K | abc123";
  watch("abc123");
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
  assert.equal(output.length, 1);
  listen("stop", null, () => {});
  watch("def456");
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
  listen("stop", null, () => {});
  watch("xyz123");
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
  assert.deepEqual(manifest.optional_host_permissions, [
    "https://*.tradesystem.io/*",
  ]);
  assert.deepEqual(manifest.content_scripts.flatMap(script => script.matches), [
    "https://floejournal.com/*",
  ]);
  assert.deepEqual(
    Object.keys(files).sort(),
    [
      "manifest.json",
      manifest.action.default_popup,
      "popup.js",
      "panel.js",
      "overlay.js",
      "disclosures.css",
      "frost.css",
      "csv.js",
      "symbols.js",
      "performance.js",
      "reports.js",
      "brokers.js",
      "folder.js",
      "review.html",
      "review.js",
      manifest.background.service_worker,
      ...Object.values(manifest.icons),
      "explorer.js",
      "watch.js",
    "guide.js",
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
  const location = { origin: "https://floejournal.com" };
  const window = {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    postMessage(data, origin) {
      assert.equal(origin, location.origin);
      messages.push(data);
    },
  };
  const dataset = {};
  const pending = {
    one: { name: "private", pnl: 10 },
    autoCapture: { name: "private" },
  };
  let tick, change, reads = 0;
  const flush = () => new Promise((resolve) => setImmediate(resolve));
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
      MutationObserver: class {
        constructor(fn) { tick = fn; }
        observe() {}
      },
      chrome: {
        runtime: {
          getManifest: () => ({ version: "0.2.0" }),
          onMessage: { addListener() {} },
        },
        storage: {
          onChanged: { addListener(fn) { change = fn; } },
          local: {
            getKeys: async () => Object.keys(pending),
            get: async (keys) => {
              reads++;
              return Object.fromEntries(keys.map(key => [key, pending[key]]));
            },
            remove: async (keys) => {
              removed.push(...keys);
              for (const key of keys) delete pending[key];
            },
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
  assert.equal(reads, 0);
  const delivered = tick();
  await new Promise((resolve) => setImmediate(resolve));
  const { token, tradeBatch } = messages[1];
  assert.equal(tradeBatch.length, 1);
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
  send({ partial: messages.at(-1).token, indices: [] });
  await retry;
  assert.deepEqual(removed, ["one"]);

  const count = messages.length;
  await tick();
  assert.equal(messages.length, count);
  pending.two = { name: "corrected" };
  change({ two: { newValue: pending.two } }, "local");
  await flush();
  assert.equal(messages.at(-1).tradeBatch[0].name, "corrected");
  pending.two = { name: "updated during save" };
  change({ two: { newValue: pending.two } }, "local");
  send({ received: messages.at(-1).token });
  await flush();
  assert.deepEqual(removed, ["one"]);
  assert.equal(messages.at(-1).tradeBatch[0].name, "updated during save");
  send({ received: messages.at(-1).token });
  await flush();
  assert.deepEqual(removed, ["one", "two"]);

  for (let i = 0; i < 101; i++) pending[i] = { pnl: i };
  change({ 0: { newValue: pending[0] } }, "local");
  await flush();
  assert.equal(messages.at(-1).tradeBatch.length, 100);
  send({ received: messages.at(-1).token });
  await flush();
  assert.equal(messages.at(-1).tradeBatch.length, 1);
  send({ received: messages.at(-1).token });
  await flush();
  assert.deepEqual(Object.keys(pending), ["autoCapture"]);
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
  await send(plan, "https://trader.tradovate.com.example.org/");
  assert.equal(url, undefined);
  await send(plan, "https://trader.tradovate.com/");
  assert.ok(new URL(url).searchParams.get("draft"));
  const read = () => ({ readPlan: new URL(url).searchParams.get("draft") });
  assert.equal(await send(read(), chart), undefined);
  assert.equal(await send(read(), url.replace("floejournal.com", "floejournal.com.example.org")), undefined);
  assert.equal(await send({ readPlan: "other" }, url), null);
  assert.equal(await send(read(), url), plan.chartPlan);
  assert.equal(await send(read(), url), null);
  await send(plan, chart);
  now = 900001;
  assert.equal(await send(read(), url), null);
  assert.deepEqual(items, {});
});

test("only the popup can register capture for one granted site, and revocation stops it", async () => {
  const popup = "chrome-extension://fixture/popup.html";
  const origin = "https://app.tradesystem.io";
  const config = { origin, name: "demo123" };
  const local = {};
  let handler,
    revoked,
    registered,
    granted = false;
  const chrome = {
    tabs: {},
    runtime: {
      getURL: () => popup,
      onMessage: {
        addListener(fn) {
          handler = fn;
        },
      },
    },
    storage: {
      local: {
        get: async () => local,
        set: async (data) => Object.assign(local, data),
        remove: async (key) => delete local[key],
      },
    },
    permissions: {
      contains: async ({ origins }) => granted && origins[0] === origin + "/*",
      remove: async () => {
        granted = false;
      },
      onRemoved: {
        addListener(fn) {
          revoked = fn;
        },
      },
    },
    scripting: {
      registerContentScripts: async ([script]) => {
        registered = script;
      },
      unregisterContentScripts: async () => {
        registered = null;
      },
    },
  };
  runInNewContext(
    readFileSync(new URL("../extension/draft.js", import.meta.url), "utf8"),
    { chrome },
  );
  const send = (capture, url = popup) =>
    new Promise((resolve) => handler({ capture }, { url }, resolve));
  assert.equal(await send(config), false);
  granted = true;
  await send(config, origin);
  assert.equal(registered, undefined);
  assert.equal(await send(config), true);
  assert.equal(registered.matches.join(), origin + "/*");
  assert.equal(registered.persistAcrossSessions, true);
  assert.deepEqual({ ...local.autoCapture }, config);
  assert.equal(await send({ ...config, name: "other" }), false);
  granted = false;
  await revoked();
  assert.equal(registered, null);
  assert.equal(local.autoCapture, undefined);
  granted = true;
  await send(config);
  assert.equal(await send("stop"), true);
  assert.equal(granted, false);
  assert.equal(local.autoCapture, undefined);
});

test("saved capture resumes for one site and account, pauses on switch and stops across tabs", async () => {
  const origin = "https://app.tradesystem.io";
  const config = { origin, name: "demo123" };
  const el = {
    innerText:
      "MES SHORT · 2026-07-14 09:00:05 Exit 09:04:03 1 contract 3m 58s 5,000 → 5,001 -$6.25",
    dataset: { accountId: "other" },
    getClientRects: () => [1],
  };
  let scan,
    change,
    now = 0;
  const output = [];
  const context = {
    location: { origin },
    Date: { now: () => now },
    setInterval(fn) {
      scan = fn;
      return 1;
    },
    clearInterval() {
      scan = null;
    },
    document: {
      removeEventListener() {},
      querySelectorAll(s) {
        return s.startsWith("button") || s === "[data-account-id]" ? [el] : [];
      },
    },
    chrome: {
      runtime: { onMessage: { addListener() {} } },
      storage: {
        local: {
          get: async () => ({
            autoCapture: { ...config, origin: "https://other.tradesystem.io" },
          }),
          set: async (batch) => output.push(...Object.values(batch)),
        },
        onChanged: {
          addListener(fn) {
            change = fn;
          },
        },
      },
    },
  };
  for (const file of ["explorer", "watch"])
    runInNewContext(
      readFileSync(
        new URL("../extension/" + file + ".js", import.meta.url),
        "utf8",
      ),
      context,
    );
  await new Promise(setImmediate);
  assert.equal(scan, undefined);
  change({ autoCapture: { newValue: config } }, "local");
  async function settle() {
    await scan();
    now += 1500;
    await scan();
  }
  await settle();
  assert.equal(output.length, 0);
  el.dataset.accountId = config.name;
  await settle();
  await settle();
  assert.equal(output.length, 1);
  assert.equal(output[0].name, config.name);
  el.dataset.accountId = "other";
  el.innerText = el.innerText.replace("6.25", "9.25");
  await settle();
  assert.equal(output.length, 1);
  change({ autoCapture: { oldValue: config } }, "local");
  assert.equal(scan, null);
});
