// Extension links, sharing one Google sign-in between tabs, and the funded-rules guide, in the built app.
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({ headless: true, channel: "chromium" });
try {
  const site = "https://floejournal.com";
  const errors = [];
  const open = async () => {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 }, reducedMotion: "reduce", serviceWorkers: "block" });
  context.setDefaultTimeout(8000);
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/tradovate") return route.fulfill({ status: 404, json: { enabled: false } });
    let path = "dist" + url.pathname + (["/app", "/index"].includes(url.pathname) ? ".html" : "");
    if (url.pathname === "/") path = "dist/index.html";
    if (/^\/rules\/[\w-]+$/.test(url.pathname)) path += ".html";
    if (url.origin !== site || !existsSync(path) || path.endsWith("/")) return route.abort();
    return route.fulfill({ path });
  });
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  return context;
  };
  const context = await open();
  mkdirSync("browser-results", { recursive: true });
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  const page = await context.newPage();
  await page.goto(site + "/app");
  await page.click("[data-setup=local]");
  await page.locator("#view").waitFor();

  // The extension's Historical Trades link stays in the app, and a reload doesn't jump back to it.
  await page.goto(site + "/app?connect=history#trade-log");
  await page.locator("#ts-rows").waitFor();
  assert.equal(page.url(), site + "/app#connections/TradeSystem");
  assert.ok(await page.locator("#ts-import").isDisabled());
  await page.screenshot({ path: "browser-results/past-trades.png" });
  assert.ok(await fits(page));

  // Rows import once; the same rows again are all duplicates.
  const rows = "symbol,side,day,time,qty,pnl\nMES,SHORT,2026-07-14,09:04:03,1,-6.25\nMNQ,LONG,2026-07-14,10:15:00,2,40";
  const add = async () => {
    await page.fill("#ts-name", "demo123");
    await page.setInputFiles("#ts-files", { name: "history.csv", mimeType: "text/csv", buffer: Buffer.from(rows) });
  };
  await add();
  await page.waitForFunction(() => !document.querySelector("#ts-import").disabled);
  await page.click("#ts-import");
  const saved = () => page.evaluate(() => Object.values(localStorage).join(" ").split("2026-07-14").length > 1);
  await page.waitForFunction(() => /\d/.test(document.querySelector("#ts-result")?.textContent || ""));
  assert.ok(await saved());
  await page.reload();
  await page.locator("#ts-rows").waitFor();
  await add();
  await page.waitForFunction(() => /duplicate|already/i.test(document.querySelector("#ts-preview")?.textContent || ""));
  console.log("Second import: " + (await page.textContent("#ts-preview")).replace(/\s+/g, " ").trim());
  assert.ok(await page.locator("#ts-import").isDisabled());

  // A plan drawn on the chart opens a filled-in trade form.
  const key = "11111111-1111-4111-8111-111111111111";
  await page.goto(site + "/app?draft=" + key);
  await page.waitForFunction((k) => document.documentElement.dataset.chartReady === k, key);
  await page.evaluate((k) => postMessage({ chartDraft: k, plan: { instrument: "MNQ", contracts: "2", dir: "Long", entry: "21900", stop: "21880", target: "21960", exit: "" } }, location.origin), key);
  await page.waitForFunction(() => [...document.querySelectorAll("dialog[open] input")].some((i) => i.value === "21900"));
  for (const v of ["21880", "21960"]) assert.ok(await page.evaluate((x) => [...document.querySelectorAll("dialog[open] input")].some((i) => i.value === x), v), v);
  assert.equal(new URL(page.url()).search, "");
  await page.screenshot({ path: "browser-results/chart-draft.png" });

  // Pace Labs in the account picker, then the guide itself on a wide and a narrow screen.
  await page.goto(site + "/app#home");
  await page.reload();
  await page.locator("#view").waitFor();
  await page.evaluate(() => (location.hash = "#accounts/new"));
  await page.click('[data-firm-pick="pace"]');
  const labs = page.locator(".wiz-card-in", { hasText: "Labs Drop 001" });
  assert.match(await labs.locator(".wiz-facts").textContent(), /\$199/);
  const standard = page.locator(".wiz-card-in").first();
  for (const [card, name] of [[standard, "standard"], [labs, "labs"]]) {
    await card.locator(".funded-guide > summary").evaluate((el) => el.click());
    await card.locator(".funded-guide").evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `browser-results/funded-${name}.png` });
    assert.ok(await card.locator(".fr-body section").count() > 1);
  }
  assert.match(await labs.locator(".fr-body").textContent(), /never locks/);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("html[data-look=midnight]").waitFor();
  await labs.locator(".funded-guide").evaluate((el) => el.scrollIntoView({ block: "start", inline: "center" }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: "browser-results/funded-phone.png" });
  assert.ok(await fits(page));

  // The same guide on the public site.
  const home = await (await open()).newPage();
  await home.goto(site + "/");
  await home.locator('[data-firm="pace"]').click();
  await home.locator(".firm-dialog .funded-guide > summary").first().click();
  await home.locator(".firm-dialog .funded-guide").first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await home.waitForTimeout(300);
  await home.screenshot({ path: "browser-results/funded-site.png" });

  assert.deepEqual(errors, []);
  console.log("links-rules-browser: extension links, chart plan and funded rules pass");
} finally {
  await browser.close();
}
