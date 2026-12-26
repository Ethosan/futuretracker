// The summary the Android home screen widgets draw.
import test from "node:test";
import assert from "node:assert/strict";
import { widgetSnapshot, fromApp } from "../src/app/widgets.js";
import { newAccount, rulesFromPreset } from "../src/app/model.js";

const at = new Date("2026-12-28T15:00:00Z"); // Monday, 10 AM New York
const acc = (label, firm, plan, size, status, extra = {}) =>
  newAccount({ label, firm, firmName: { pace: "Pace Futures", lucid: "Lucid Trading", tradeify: "Tradeify" }[firm], plan, size, status, rules: rulesFromPreset(firm, plan, size), purchasedAt: "2026-12-01", activatedAt: "2026-12-01", ...extra });

test("today, loss room, worst news first and the New York clock", () => {
  const pace = acc("PACE-STD-50K-5510", "pace", "pace-standard", 50000, "eval");
  const tfy = acc("TFY-SEL-50K-4821", "tradeify", "tradeify-select-40", 50000, "eval");
  const trades = [
    { id: "1", account: pace.label, date: "2026-12-22", netPnl: -1500 },
    { id: "2", account: pace.label, date: "2026-12-28", netPnl: -300, entryTime: "09:40" },
    { id: "3", account: tfy.label, date: "2026-12-28", netPnl: 712, entryTime: "09:45" },
  ];
  const s = widgetSnapshot({ accounts: [tfy, pace], trades, enriched: trades, txns: [], logos: [] }, at);
  assert.equal(s.v, 1);
  assert.equal(s.day, "2026-12-28");
  assert.equal(s.today.pnl, 412);
  assert.equal(s.today.text, "+$412");
  assert.equal(s.today.sub, "2 trades · 2 accounts");
  assert.equal(s.accounts.length, 2);
  assert.ok(s.accounts.every((a) => a.name && /^#[0-9a-f]{6}$/i.test(a.color) && a.glyph));
  assert.equal(s.accounts[0].tag, "5510");
  assert.equal(s.ny.open, true);
  assert.equal(new Date(s.ny.at).toISOString(), "2026-12-28T21:00:00.000Z");
  assert.equal(new Date(s.dayEnds).toISOString(), "2026-12-28T23:00:00.000Z");
  if (s.loss) assert.ok(s.loss.pct >= 0 && s.loss.pct <= 1);
  JSON.parse(JSON.stringify(s));
});

test("an empty journal still gives a summary the widgets can draw", () => {
  const s = widgetSnapshot({ accounts: [], trades: [], enriched: [], txns: [], logos: [] }, at);
  assert.equal(s.today.text, "$0");
  assert.equal(s.today.sub, "No trades yet");
  assert.equal(s.loss, null);
  assert.equal(s.payout, null);
  assert.deepEqual(s.accounts, []);
});

test("only the app's own message opens the widget link", () => {
  const origin = "https://floe.ethantam.dev";
  const port = {};
  const app = { data: "floe-widgets", source: null, origin, ports: [port] };
  assert.equal(fromApp(app, origin), true);
  // Another page that opened Floe in a window, or a popup posting back, has a window as its source.
  assert.equal(fromApp({ ...app, source: {} }, origin), false);
  assert.equal(fromApp({ ...app, origin: "https://evil.example" }, origin), false);
  assert.equal(fromApp({ ...app, data: "hello" }, origin), false);
  assert.equal(fromApp({ ...app, ports: [] }, origin), false);
  assert.equal(fromApp({ ...app, ports: [port, port] }, origin), false);
});
