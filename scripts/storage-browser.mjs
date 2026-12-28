// Moves a journal between this device, Floe cloud and Google Drive in the built app, with stand-ins for both servers.
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { tradeToRow } from "../src/trade.js";

const browser = await chromium.launch({ headless: true, channel: "chromium" });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce", serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(20000);
  const site = "https://floejournal.com";
  const cloud = new Map();
  const tabs = { Trades: [] };
  let cloudUp = true;
  let clock = 1000;
  await page.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const body = () => JSON.parse(req.postData() || "{}");
    if (url.pathname === "/api/tradovate") return route.fulfill({ status: 404, json: { enabled: false } });
    if (url.pathname === "/api/sync") {
      if (!cloudUp) return route.fulfill({ status: 503, json: {} });
      for (const c of body().changes) cloud.set(c.id, { ...c, deleted: !!c.deleted, updatedAt: ++clock });
      return route.fulfill({ json: { now: clock, items: [...cloud.values()] } });
    }
    if (url.hostname === "www.googleapis.com") return route.fulfill({ json: { files: [{ id: "SHEET" }] } });
    if (url.hostname === "sheets.googleapis.com") {
      const path = decodeURIComponent(url.pathname);
      if (path.endsWith("/SHEET:batchUpdate")) return (tabs.Meta = []), route.fulfill({ json: {} });
      if (path.endsWith("/SHEET")) return route.fulfill({ json: { sheets: Object.keys(tabs).map((title) => ({ properties: { title, sheetId: 0 } })) } });
      if (path.endsWith("values:batchUpdate")) {
        for (const { range, values } of body().data) tabs[range.split("!")[0]][+range.match(/!A(\d+)/)[1] - 1] = values[0];
        return route.fulfill({ json: {} });
      }
      const [, tab, range = ""] = path.match(/values\/(\w+)!?([^:]*(?::\w+)?)/);
      if (path.endsWith(":append")) return tabs[tab].push(...body().values), route.fulfill({ json: {} });
      if (req.method() === "PUT") return (tabs[tab][0] = body().values[0]), route.fulfill({ json: {} });
      const rows = range === "1:1" ? tabs[tab].slice(0, 1) : range === "A2:E" ? tabs[tab].slice(1) : range === "A:A" ? tabs[tab].map((r) => [r[0]]) : tabs[tab];
      return route.fulfill({ json: { values: rows } });
    }
    const file = "dist" + url.pathname + (url.pathname === "/app" ? ".html" : "");
    if (url.origin !== site || !existsSync(file) || file.endsWith("/")) return route.abort();
    return route.fulfill({ path: file });
  });
  mkdirSync("browser-results", { recursive: true });

  await page.goto(site + "/app");
  await page.click("[data-setup=local]");
  await page.locator("#view").waitFor();
  const legs = { entry: [{ qty: 1, price: 10 }, { qty: 1, price: 11 }], exit: [{ qty: 2, price: 12 }] };
  const rows = [tradeToRow({ id: "t1", date: "2026-12-29", instrument: "MNQ", netPnl: 50, notes: "fills", legs }), tradeToRow({ id: "t2", date: "2026-12-29", instrument: "MES", netPnl: -20, notes: "" })];
  await page.evaluate((rows) => {
    localStorage.tj_trades = JSON.stringify(rows);
    localStorage.tj_meta_local = JSON.stringify([{ id: "txn_1", kind: "txn", type: "fee", amount: 99, date: "2026-12-29", updatedAt: "2026-12-29T01:00:00Z" }]);
    sessionStorage.tj_gtoken = JSON.stringify({ value: "example", expires: Date.now() + 3600000 });
  }, rows);

  const mode = () => page.evaluate(() => JSON.parse(localStorage.tj_config).mode);
  const open = async () => {
    await page.goto(site + "/app#settings");
    await page.reload();
    await page.click("[data-storage]");
    await page.locator("dialog.sheet [data-place]").first().waitFor();
  };
  const move = async (to) => {
    await open();
    await page.click(`[data-place=${to}]`);
    if (to === "cloud") await page.screenshot({ path: "browser-results/storage-choice.png" });
    await page.click("[data-go]");
  };
  const arrives = async (to) => {
    await move(to);
    await page.getByText("Open my journal").waitFor();
    assert.match(await page.textContent("[data-move-text]"), /Done\. 2 trades/);
    if (to === "cloud") await page.screenshot({ path: "browser-results/storage-done.png" });
    assert.equal(await mode(), to);
    await Promise.all([page.waitForEvent("load"), page.click("[data-go]")]);
    await page.locator("[data-storage]").waitFor();
    assert.ok(page.url().includes("/app"), "stays in the app");
  };

  cloudUp = false;
  await move("cloud");
  await page.locator("[data-move-error]:visible").waitFor();
  assert.equal(await mode(), "local", "a failed move leaves the journal where it was");
  await page.screenshot({ path: "browser-results/storage-error.png" });
  cloudUp = true;

  await arrives("cloud");
  assert.match(cloud.get("t1").data.notes, /fills./s, "partial fills go along");
  assert.equal(cloud.get("txn_1").data.amount, 99);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.tj_trades).length), 2, "the old copy stays");

  // An edit made in the cloud wins over the older copy still on this device.
  cloud.get("t2").data.netPnl = "75";
  await arrives("local");
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.tj_trades).map((t) => [t.id, String(t.netPnl)])), [["t1", "50"], ["t2", "75"]]);

  await arrives("google");
  assert.deepEqual(tabs.Trades.slice(1).map((r) => r[0]), ["t1", "t2"]);
  assert.ok(tabs.Meta.some((r) => r[0] === "txn_1"));
  await arrives("cloud");

  await open();
  assert.equal(await page.locator("[aria-current=true] .title").textContent(), "Floe cloud");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log("storage-browser: moves between device, cloud and Drive pass");
} finally {
  await browser.close();
}
