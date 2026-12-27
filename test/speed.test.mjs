// The fast New York clock and the reused formatters must read exactly like the slow Intl calls they replace.
import test from "node:test";
import assert from "node:assert/strict";
import { nyClock, momentIn, sessionDay } from "../src/app/market.js";
import { formatNumber, formatDate } from "../src/intl.js";
import { usd, niceDate } from "../src/app/ui.js";
import { money, timeIn } from "../src/format.js";

const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
function slowClock(at) {
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return { day: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute), dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), offset: Math.round((wall - at.getTime()) / 60000) };
}

test("nyClock matches Intl around every daylight saving switch and at random moments", () => {
  for (let y = 2018; y <= 2032; y++)
    for (const [m, d0] of [[2, 6], [10, 30]])
      for (let d = d0; d < d0 + 10; d++)
        for (let i = 0; i < 360; i += 11) {
          const at = new Date(Date.UTC(y, m, d, 4) + i * 60000 + (i % 60) * 1000 + 499);
          assert.deepEqual(nyClock(at), slowClock(at), at.toISOString());
        }
  let seed = 3;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const at = new Date(Date.UTC(2000, 0, 1) + r() * 40 * 365.25 * 864e5);
    assert.deepEqual(nyClock(at), slowClock(at), at.toISOString());
  }
});

test("session days and moments still land on the right trading day", () => {
  assert.equal(sessionDay(new Date("2026-03-09T22:30:00Z")), "2026-03-10"); // 6:30 PM New York, the next session
  assert.equal(sessionDay(new Date("2026-03-09T20:59:00Z")), "2026-03-09");
  assert.equal(momentIn("2026-03-10", "09:30").getHours(), 9);
  assert.equal(momentIn("", "09:30"), null);
  // Remembered answers come back as fresh Dates, so changing one never changes the next.
  const a = momentIn("2026-03-10", "09:30");
  a.setFullYear(1999);
  assert.equal(momentIn("2026-03-10", "09:30").getFullYear(), 2026);
  assert.equal(momentIn("2026-03-10", "nonsense"), null);
});

test("reused formatters read like toLocaleString and toLocaleDateString", () => {
  for (const n of [0, 0.004, 1, -1234.5, 99999.999, 1e7, NaN]) {
    assert.equal(formatNumber(n, "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }
  const d = new Date("2025-07-04T12:00");
  assert.equal(formatDate(d, undefined, { weekday: "short", day: "numeric", month: "short" }), d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }));
  assert.equal(formatDate(new Date("nope"), undefined, { month: "short" }), "Invalid Date");
  assert.equal(usd(-1234.5), "−$1,234.50");
  assert.equal(usd(1234.4, { cents: false }), "+$1,234");
  assert.equal(money(-12.3), "-$12.30");
  assert.equal(niceDate("2025-07-04"), d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }));
  assert.equal(niceDate(""), "");
  assert.equal(timeIn("09:30", "2026-03-10", "Not/AZone"), "09:30");
});

test("New York weekday and hour for the heatmap match Intl", async () => {
  const { whenOf } = await import("../src/app/analytics.js");
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" });
  const hour = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" });
  for (let i = 0; i < 2000; i++) {
    const at = new Date(Date.UTC(2026, 0, 1) + i * 4.3e6);
    const w = whenOf({ date: "2026-01-01", entryTime: "09:30", entryAt: at.toISOString() }, "et");
    assert.deepEqual(w, { day: day.format(at), hour: Number(hour.format(at)) }, at.toISOString());
  }
});
