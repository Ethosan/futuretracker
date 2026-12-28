// Sideways rows with a mouse: arrows, drag and wheel, in the built app.
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { newAccount } from "../src/app/model.js";

const browser = await chromium.launch({ headless: true, channel: "chromium" });
try {
  const site = "https://floejournal.com";
  const errors = [];
  const open = async (options) => {
    const page = await (await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", ...options })).newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/tradovate") return route.fulfill({ status: 404, json: { enabled: false } });
      const path = "dist" + url.pathname + (url.pathname === "/app" ? ".html" : "");
      if (url.origin !== site || !existsSync(path) || path.endsWith("/")) return route.abort();
      return route.fulfill({ path });
    });
    await page.goto(site + "/app");
    await page.click("[data-setup=local]");
    await page.locator("#view").waitFor();
    return page;
  };
  const pickFirm = async (page) => {
    await page.evaluate(() => (location.hash = "#accounts/new"));
    await page.click('[data-firm-pick="tradeify"]');
    await page.locator("[data-rail]").waitFor();
  };
  const left = (page, sel) => page.locator(sel).evaluate((el) => el.scrollLeft);
  const card = (page) => page.locator(".wiz-dots i").evaluateAll((d) => d.findIndex((i) => i.className === "on"));
  const until = (page, n) => page.waitForFunction((n) => [...document.querySelectorAll(".wiz-dots i")].findIndex((i) => i.className === "on") === n, n);
  mkdirSync("browser-results", { recursive: true });

  const page = await open({ viewport: { width: 1300, height: 830 } });
  await pickFirm(page);
  const count = await page.locator(".wiz-dots i").count();
  assert.ok(count > 2);
  const [prev, next] = [page.locator('[data-rail-step="-1"]'), page.locator('[data-rail-step="1"]')];
  assert.equal(await prev.getAttribute("aria-disabled"), "true");
  for (let i = 1; i < count; i++) {
    await next.click();
    await until(page, i);
  }
  assert.equal(await next.getAttribute("aria-disabled"), "true");
  await prev.click();
  await until(page, count - 2);
  await page.screenshot({ path: "browser-results/account-cards-desktop.png" });

  // Dragging across a size button moves one card and doesn't press the button.
  while ((await card(page)) > 0) {
    const to = (await card(page)) - 1;
    await prev.click();
    await until(page, to);
  }
  const size = page.locator('[data-card="0"] [data-size-pick]').last();
  const pressed = await size.getAttribute("aria-pressed");
  const box = await size.boundingBox();
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + 5, { steps: 4 });
  await page.mouse.up();
  await until(page, 1);
  await page.waitForTimeout(500);
  assert.equal(await card(page), 1);
  assert.equal(await size.getAttribute("aria-pressed"), pressed);
  // A plain click still works.
  await prev.click();
  await until(page, 0);
  await page.locator('[data-card="0"] [data-size-pick]').first().click();
  assert.equal(await page.locator('[data-card="0"] [data-size-pick]').first().getAttribute("aria-pressed"), "true");

  // The firm row in the trade sheet: wheel and drag.
  await page.evaluate((list) => (localStorage.tj_meta_local = JSON.stringify(list)),
    ["Tradeify", "Topstep", "Apex Trader Funding", "My Funded Futures", "Take Profit Trader", "Lucid Trading", "Alpha Futures", "Bulenox"].map((firmName, i) =>
      newAccount({ id: "a" + i, label: firmName + " 1", firm: "other", firmName, status: "eval" })));
  await page.goto(site + "/app#trades");
  await page.reload();
  await page.locator("[data-new-trade]:visible").first().click();
  if (await page.locator("[data-ap-steps]").isHidden()) await page.click("[data-ap-open]");
  const firms = page.locator(".ap-firms");
  assert.ok(await firms.evaluate((el) => el.scrollWidth > el.clientWidth));
  await firms.hover();
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(() => document.querySelector(".ap-firms").scrollLeft > 50);
  await page.screenshot({ path: "browser-results/account-firms-desktop.png" });
  const before = await left(page, ".ap-firms");
  const f = await firms.boundingBox();
  await page.mouse.move(f.x + 60, f.y + f.height / 2);
  await page.mouse.down();
  await page.mouse.move(f.x + 130, f.y + f.height / 2, { steps: 4 });
  await page.mouse.up();
  assert.ok((await left(page, ".ap-firms")) < before);

  // Phones keep the swipe wording and no arrows.
  const phone = await open({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  await pickFirm(phone);
  assert.ok(await phone.locator('[data-rail-step="1"]').isHidden());
  assert.ok(await phone.locator(".by-touch").isVisible());
  await phone.screenshot({ path: "browser-results/account-cards-phone.png" });
  assert.deepEqual(errors, []);
  console.log("side-scroll-browser: arrows, drag and wheel pass");
} finally {
  await browser.close();
}
