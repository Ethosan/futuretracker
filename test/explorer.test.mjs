import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { pastedTrades, fromTradeSystem } from "../src/closed-trades.js";
import { performancePanel, dayRecap } from "../src/views/performance.js";

const line =
  "MES SHORT · 2026-07-14 09:00:05 Exit 09:04:03 1 contract 3m 58s 5,000 → 5,001 -$6.25 Select to review";
test("explorer paste handles ET, signed results, repeated rows and bad dates", () => {
  const result = pastedTrades(
    line + "\n" + line.replace("-$6.25", "+$10.00").replace("07-14", "01-14"),
    "sample",
  );
  assert.deepEqual(
    result.items.map((i) => i.trade.netPnl),
    [-6.25, 10],
  );
  assert.deepEqual(
    result.items.map((i) => new Date(i.stamp).getUTCHours()),
    [13, 14],
  );
  assert.throws(() => pastedTrades(line.replace("07-14", "02-31"), "sample"));
  assert.throws(() => pastedTrades("Calendar 10 trades $123", "sample"));
  assert.equal(
    pastedTrades(line.replace("-$", "− $"), "sample").items[0].trade.netPnl,
    -6.25,
  );
  assert.equal(
    pastedTrades(
      line.replace("07-14", "07-14").replace("-$", "Breakout -$"),
      "sample",
    ).items[0].trade.netPnl,
    -6.25,
  );
  assert.equal(
    result.items[0].trade.id,
    pastedTrades(
      "Exit Jul 14, 2026, 9:04 AM EDT MES 1 qty SHORT Loss -$6.25",
      "sample",
    ).items[0].trade.id,
  );
});
test("watcher matches selectable explorer rows, keeps stable ownership and deduplicates", async () => {
  let listener,
    scan,
    now = 0;
  const records = [];
  const el = {
    innerText: line,
    getClientRects: () => [1],
    dataset: { accountId: "testAccount" },
  };
  const context = {
    document: {
      querySelectorAll: (s) => (s.startsWith("button") || s === "[data-account-id]" ? [el] : []),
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
            listener = fn;
          },
        },
      },
      storage: {
        local: { set: async (rows) => records.push(...Object.values(rows)) },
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
  listener({watch:"testAccount"}, null, () => {});
  await scan();
  now += 1500;
  await scan();
  await scan();
  assert.equal(records.length, 1);
  assert.equal(
    fromTradeSystem(records[0]).trade.id,
    pastedTrades(line, "testAccount").items[0].trade.id,
  );
});
test("performance includes flat closes and keeps session totals separate", () => {
  const panel = performancePanel([
    { netPnl: 20, outcome: "W" },
    { netPnl: -10, outcome: "L" },
    { netPnl: 0, outcome: "BE" },
  ]);
  for (const value of ["33.3%", "2.00", "+$3.33", "1 BE"])
    assert.ok(panel.includes(value));
  assert.match(
    dayRecap("2026-01-01", { "2026-01-01": { pnl: 20, trades: 1, wins: 1 } }, [
      "2026-01-01",
    ]),
    /\+\$20.00/,
  );
});
