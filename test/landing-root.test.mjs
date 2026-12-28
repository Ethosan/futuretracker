import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sandbox = { URLSearchParams };
sandbox.self = sandbox;
vm.runInNewContext(readFileSync("public/home.js", "utf8"), sandbox);
const target = (url, hasJournal = false, installed = false) => {
  const u = new URL(url, "https://floejournal.com");
  return sandbox.floeAppTarget({ search: u.search, hash: u.hash }, hasJournal, installed);
};

test("a first visit to / stays on the landing page", () => {
  assert.equal(target("/"), null);
  assert.equal(target("/?utm_source=google"), null);
  assert.equal(target("/#faq"), null);
  assert.equal(target("/#tour"), null);
});

test("people who already use the app go straight to /app", () => {
  assert.equal(target("/", true), "/app");
  assert.equal(target("/#faq", true), "/app#faq");
  assert.equal(target("/", false, true), "/app");
});

test("old links to the app keep working", () => {
  assert.equal(target("/?demo"), "/app?demo");
  assert.equal(target("/?demo&session=trade#trades"), "/app?demo&session=trade#trades");
  assert.equal(target("/?connect=extension"), "/app?connect=extension");
  assert.equal(target("/#trades"), "/app#trades");
  assert.equal(target("/#account/abc"), "/app#account/abc");
});

test("the landing page is the home page and the app is not indexed", () => {
  const home = readFileSync("index.html", "utf8");
  const app = readFileSync("app.html", "utf8");
  assert.ok(home.indexOf('<script src="/home.js"></script>') < home.indexOf("<title>"));
  assert.match(home, /rel="canonical" href="https:\/\/floejournal\.com\/"/);
  assert.doesNotMatch(home, /floejournal\.com\/landing["#]/);
  assert.match(app, /name="robots" content="noindex/);
  assert.match(app, /src="\/src\/app\/main\.js"/);
});

test("every image on the landing page has alt text, for Bing's SEO check", () => {
  const imgs = readFileSync("index.html", "utf8").match(/<img\b[^>]*>/g);
  assert.ok(imgs.length > 0);
  for (const img of imgs) assert.match(img, /\balt="[^"]+"/, img);
});

test("the phone preview and MNQ walkthrough have separate controls", () => {
  const home = readFileSync("index.html", "utf8");
  const hero = home.match(/<section class="hero scene"[\s\S]*?<\/section>/)[0];
  for (const hook of ["data-hero-img", "data-floats", "data-pager", "data-tilt"]) {
    assert.ok(hero.includes(hook), hook);
  }
  assert.match(hero, /href="\/app\?demo"/);
  assert.doesNotMatch(hero, /data-sample/);
  assert.match(home, /data-sample/);
  assert.match(home, /\/app\?demo&session=trade#trades/);
});

test("the hero offers navigation and current demo captures", () => {
  const home = readFileSync("index.html", "utf8");
  assert.match(home, /data-play aria-label="Pause previews"/);
  assert.match(home, /data-shift="-1"/);
  assert.match(home, /data-shift="1"/);
  assert.match(home, /href="\/app#connections"/);
  for (const screen of ["accounts", "connections", "trades", "insights", "money"]) {
    const capture = readFileSync("public/landing/shots/preview-" + screen + ".jpg");
    assert.equal(capture.readUInt16BE(0), 0xffd8, screen);
  }
});
