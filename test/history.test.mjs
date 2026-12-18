import test from "node:test";
import assert from "node:assert/strict";
import { historyPreview, writeHistory } from "../src/import-history.js";
import { fromTradeSystem } from "../src/closed-trades.js";
const csv = "symbol,side,day,time,qty,pnl\n";
const line = "MES,SHORT,2026-07-14,09:04:03,1,-6.25";
const file = (...rows) => ({
  name: "history.csv",
  csv: true,
  text: csv + rows.join("\n"),
});
const id = "acct123";
const sample = {
  symbol: "MES",
  side: "SHORT",
  day: "2026-07-14",
  time: "09:04:03",
  qty: 1,
  pnl: -6.25,
  n: 1,
  name: id,
};

test("history aligns CSV, pasted Explorer and watcher IDs, preserving repeated fills in a page", () => {
  const { trade } = fromTradeSystem(sample);
  const page = {
    name: "page.txt",
    text: "MES SHORT · 2026-07-14 09:00:05 Exit 09:04:03 1 contract 3m 58s 5,000 → 5,001 -$6.25",
  };
  const plan = historyPreview(
    [file(line, line), page, file(line)],
    id,
    "",
    "",
    [trade],
  );
  assert.equal(plan.duplicates, 3);
  assert.equal(plan.trades.length, 1);
  assert.equal(
    plan.trades[0].id,
    fromTradeSystem({ ...sample, n: 2 }).trade.id,
  );
  assert.equal(plan.pnl, -6.25);
  assert.equal(
    historyPreview([page], "acct234", "", "", [trade]).trades.length,
    1,
  );
});
test("inclusive local exit date range, malformed rows, DST and invalid account", () => {
  const { trade } = fromTradeSystem(sample);
  const data = file(
    line,
    line.replace("07-14", "07-17"),
    line.replace("-6.25", ""),
    line.replace("07-14,09", "03-08,02"),
  );
  const plan = historyPreview([data], id, trade.date, trade.date, []);
  assert.equal(plan.outside, 1);
  assert.equal(plan.skipped, 2);
  assert.equal(plan.trades[0].id, trade.id);
  assert.throws(
    () => historyPreview([data], id, "2026-12-01", "2026-11-30", []),
    /end date/,
  );
  assert.throws(
    () => historyPreview([data], "All accounts", "", "", []),
    /single/,
  );
  assert.throws(
    () =>
      historyPreview(
        [{ name: "wrong.csv", csv: true, text: "bad" }],
        id,
        "",
        "",
        [],
      ),
    /wrong.csv/,
  );
});
test("history rechecks stored IDs and supports cancellation and retry between batches", async () => {
  const trades = Array.from({ length: 203 }, (_, i) => ({ id: String(i) }));
  const seen = [trades[0]],
    progress = [];
  const store = {
    kind: "local",
    loadTrades: async () => seen,
    appendMany: async (batch) => {
      seen.push(...batch);
    },
  };
  const record = ({ saved }) => progress.push(saved);
  const stopped = await writeHistory(
    store,
    trades,
    () => !progress.length,
    record,
  );
  assert.deepEqual(stopped, {
    saved: 100,
    total: 202,
    duplicates: 1,
    queued: 0,
  });
  const done = await writeHistory(store, trades, () => true, record);
  assert.deepEqual(done, {
    saved: 102,
    total: 102,
    duplicates: 101,
    queued: 0,
  });
  assert.deepEqual(progress, [100, 100, 102]);
  assert.deepEqual(seen, trades);
  store.stale = true;
  await assert.rejects(
    writeHistory(store, trades, () => true, record),
    /Reconnect/,
  );
});
test("history distinguishes pending sheet sync and propagates failed writes", async () => {
  const store = {
    loadTrades: async () => [],
    append: async () => ({ status: "queued" }),
  };
  const rows = [{ id: "A" }];
  const outcome = await writeHistory(
    store,
    rows,
    () => true,
    ({ pending }) => assert.equal(pending, true),
  );
  assert.equal(outcome.queued, 1);
  store.append = async () => {
    throw Error("write failed");
  };
  await assert.rejects(
    writeHistory(
      store,
      rows,
      () => true,
      () => {},
    ),
    /write failed/,
  );
});
