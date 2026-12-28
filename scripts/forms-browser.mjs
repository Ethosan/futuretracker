// The account and payout forms in a real browser: switches keep their shape, boxes line up, dates save.
// Run `npm run build` first.
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const site = "https://floejournal.com";
mkdirSync("browser-results", { recursive: true });

// Every switch that shows is 51 by 31, with its knob on the right only when on.
const switches = (page) => page.evaluate(() => [...document.querySelectorAll(".toggle")].filter((el) => el.offsetWidth).map((el) => ({
  id: el.id || el.name, w: el.offsetWidth, h: el.offsetHeight, on: el.checked,
  knob: new DOMMatrix(getComputedStyle(el, "::after").transform).m41 + parseFloat(getComputedStyle(el, "::after").left),
  track: getComputedStyle(el).backgroundColor + getComputedStyle(el).backgroundImage,
})));
async function checkSwitches(page, atLeast, where) {
  const all = await switches(page);
  assert.ok(all.length >= atLeast, `${where}: ${all.length} switches`);
  for (const s of all) {
    assert.deepEqual([s.w, s.h], [51, 31], `${where} ${s.id}`);
    assert.equal(s.knob, s.on ? 22 : 2, `${where} ${s.id} knob`);
    assert.notEqual(s.track, "rgba(0, 0, 0, 0)none", `${where} ${s.id} track`);
  }
}
const noOverflow = async (page, where) => assert.deepEqual(await page.evaluate(() => {
  const body = document.querySelector("dialog.sheet[open] .sheet-body"), edge = body.getBoundingClientRect();
  return [...body.querySelectorAll(".field input, .field select, .field textarea")].filter((el) => el.offsetWidth).filter((el) => {
    const r = el.getBoundingClientRect(); return r.right > edge.right || r.left < edge.left || r.width < 50;
  }).map((el) => el.id);
}), [], where);

const browser = await chromium.launch({ headless: true, channel: "chromium" });
try {
  await Promise.all([[1300, "light"], [600, "light"], [375, "light"], [375, "dark"], [320, "light"]].map(async ([width, colorScheme]) => {
    const where = `${width} ${colorScheme}`;
    const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, reducedMotion: "reduce", serviceWorkers: "block" });
    context.setDefaultTimeout(8000);
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/tradovate") return route.fulfill({ status: 404, json: { enabled: false } });
      const path = `dist${url.pathname}${url.pathname === "/app" ? ".html" : ""}`;
      return url.origin === site && !path.endsWith("/") && existsSync(path) ? route.fulfill({ path }) : route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(site + "/app");
    await page.click("[data-setup=local]");
    await page.locator("#view").waitFor();

    await page.evaluate(() => (location.hash = "#accounts/new"));
    await page.click('[data-firm-pick="pace"]');
    await page.locator("[data-plan-go]").first().click();
    await page.click(".more-details > summary");
    await checkSwitches(page, 3, where);
    // Tapping the words flips the switch, and the knob follows.
    const was = await page.isChecked("#ac-savePlan");
    await page.click('label[for="ac-savePlan"]');
    assert.equal(await page.isChecked("#ac-savePlan"), !was);
    // Let the knob finish sliding, however busy the computer is.
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    await checkSwitches(page, 3, where + " flipped");
    // Dates: empty ones are marked, filling one or changing the status clears the mark.
    assert.equal(await page.locator("input[type=date][data-empty]").count(), await page.locator("input[type=date]").evaluateAll((els) => els.filter((el) => !el.value).length));
    await page.fill("#ac-passedAt", "2026-12-19");
    assert.equal(await page.locator("#ac-passedAt[data-empty]").count(), 0);
    await page.selectOption("#ac-status", "funded");
    assert.equal(await page.locator("#ac-fundedAt[data-empty]").count(), 0);
    await page.fill("#ac-label", "DEMO-1");
    await page.click(".all-rules > summary");
    await noOverflow(page, where);
    assert.equal(await page.locator("#funded-maxContracts").count(), 1);
    await page.fill("#funded-minPayout", "321");
    await page.screenshot({ path: `browser-results/forms-${width}-${colorScheme}.png` });
    await page.locator("dialog.sheet[open] .sheet-head .link").last().click();
    // Saving opens the account's page. What was typed comes back in Edit.
    await page.click("[data-edit]");
    await page.locator("#ac-label").waitFor();
    assert.deepEqual(await page.evaluate(() => ["ac-label", "ac-passedAt", "funded-minPayout"].map((id) => document.getElementById(id).value)), ["DEMO-1", "2026-12-19", "321"]);
    await checkSwitches(page, 2, where + " edit");
    await noOverflow(page, where + " edit");
    await page.locator("dialog.sheet[open] .sheet-head .link").first().click();
    await page.locator("dialog.sheet[open]").waitFor({ state: "detached" });
    // The payout sheet: its switch, and none for a fee.
    await page.locator('[data-add-txn="Payout"]').first().evaluate((el) => el.click());
    await page.locator("#tx-pending").waitFor();
    await checkSwitches(page, 1, where + " payout");
    await noOverflow(page, where + " payout");
    await page.screenshot({ path: `browser-results/forms-payout-${width}-${colorScheme}.png` });
    await page.selectOption("#tx-type", "Reset fee");
    assert.equal(await page.isVisible("#tx-pending"), false);
    assert.deepEqual(errors, []);
    await context.close();
  }));
  console.log("forms: switches, boxes and dates pass at every size");
} finally {
  await browser.close();
}
