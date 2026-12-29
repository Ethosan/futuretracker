import test from "node:test";
import assert from "node:assert/strict";
import {
  fromTradeSystem,
  fromTradingView,
  exitDate,
  pastedTrades,
} from "../src/closed-trades.js";
import { filterAccounts, normalizeTrade, tradeToRow } from "../src/trade.js";

const row = {
  name: "A1",
  time: "Exit Dec 17, 4:38 AM EST",
  symbol: "MNQ",
  side: "SHORT",
  qty: 3,
  pnl: -210.75,
  n: 1,
  observed: Date.UTC(2026, 11, 17, 10),
};

test("automatic Trades capture shares a stable ID with and without the leg badge", () => {
  const sample = { ...row, qty: 2, side: "long", pnl: 294 };
  const captured = fromTradeSystem({ ...sample, symbol: "MNQ2" });
  assert.equal(captured.trade.instrument, "MNQ");
  assert.equal(captured.trade.contracts, 2);
  assert.equal(captured.trade.id, fromTradeSystem(sample).trade.id);
  assert.equal(fromTradeSystem({ ...sample, symbol: "MNQ3" }), null);
});

test("execution expiry survives storage and overrides stale expiry on legacy recorder rows", () => {
  const { trade } = fromTradeSystem({ ...row, symbol: "CME_MINI:MNQH7" });
  assert.equal(trade.instrument, "MNQ");
  assert.equal(trade.contract, "MNQH7");
  const saved = tradeToRow(trade);
  assert.equal(saved.instrument, "MNQ");
  assert.equal(saved.contract, "MNQH7");
  assert.equal(normalizeTrade({ ...saved, contract: "MNQM7" }).contract, "MNQH7");
  assert.equal(normalizeTrade({ ...saved, contract: "" }).contract, "MNQH7");
  assert.equal(normalizeTrade({ ...saved, contract: "", id: "closed-opaque" }).contract, "");
});

test("expiry requires an explicit symbol and stays separate from the root", () => {
  for (const [symbol, expected] of [["MNQ", ""], ["CME:MNQ1!", ""], ["/mnq mar27", "MNQH27"], ["MNQM2027", "MNQM2027"]]) {
    const { trade } = fromTradeSystem({ ...row, symbol, sourceId: "opaque" });
    assert.equal(trade.instrument, "MNQ");
    assert.equal(trade.contract, expected);
  }
  const saved = tradeToRow({ instrument: "M2KZ6", contract: "M2KH7" });
  assert.equal(saved.instrument, "M2K");
  assert.equal(saved.contract, "M2KZ6");
});

test("plan labels and plain account IDs resolve to the same account", () => {
  const close = (name) => fromTradeSystem({ ...row, name });
  assert.equal(
    close("Example Flex 50K | ab1234").trade.id,
    close("ab1234").trade.id,
  );
  assert.notEqual(
    close("Example Flex 50K | ab1234").trade.id,
    close("Example Flex 50K | cd1234").trade.id,
  );
  assert.equal(close("All accounts | ab1234"), null);
  assert.equal(close("Example Flex 50K | **1234"), null);
});

test("pasted table and automatic close share an identity", () => {
  const line =
    "Exit Dec 17, 4:38 AM EST\tMNQ\n3 qty\tShort\t—\t—\tLoss\t-$210.75\tReview";
  const { items } = pastedTrades(line + "\n" + line, "A1", row.observed);
  assert.equal(items.length, 2);
  assert.equal(items[0].trade.id, fromTradeSystem(row).trade.id);
  assert.notEqual(items[1].trade.id, items[0].trade.id);
  assert.throws(() => pastedTrades(line, "All accounts"));
});

test("account, direction, dollar amount, repeated scans and identical closes", () => {
  const { trade } = fromTradeSystem(row);
  assert.equal(trade.netPnl, -210.75);
  assert.equal(trade.dir, "Short");
  assert.equal(trade.contracts, 3);
  assert.equal(trade.outcome, "L");
  assert.equal(
    fromTradeSystem({ ...row, observed: row.observed + 5000 }).trade.id,
    trade.id,
  );
  assert.notEqual(fromTradeSystem({ ...row, n: 2 }).trade.id, trade.id);
  const other = fromTradeSystem({ ...row, name: "A2" }).trade;
  assert.notEqual(other.id, trade.id);
  const trades = [trade, other, { account: "Prop" }, { account: "Live" }];
  assert.deepEqual(filterAccounts(trades, trade.account), [trade]);
  assert.equal(filterAccounts(trades, "Prop").length, 3);
  assert.equal(filterAccounts(trades, "all").length, 4);
});

test("honor US offsets, midnight, prior December and invalid dates", () => {
  assert.equal(
    exitDate(row.time, row.observed).toISOString(),
    "2026-12-17T09:38:00.000Z",
  );
  assert.equal(
    exitDate(
      "Exit Dec 31, 11:45 PM EST",
      Date.UTC(2027, 0, 1, 6),
    ).toISOString(),
    "2027-01-01T04:45:00.000Z",
  );
  assert.equal(
    exitDate("Exit Jul 1, 12:01 AM EDT", row.observed).toISOString(),
    "2026-07-01T04:01:00.000Z",
  );
  for (const patch of [
    { name: "" },
    { time: "Exit Feb 30, 4:38 AM EST" },
    { qty: 0 },
    { pnl: NaN },
    { symbol: "UNKNOWN" },
  ])
    assert.equal(fromTradeSystem({ ...row, ...patch }), null);
});

test("TradingView balance history excludes commission rows and separates paper accounts", () => {
  const csv =
    'Time,Realized P&L (value),Realized P&L (currency),Action\n2026-12-17 13:15:03,"$ (100.00)",USD,"Close long position for symbol CME_MINI:MNQ1! at price 27000.00 for 2 units. Position AVG Price was 27025.0000, currency: USD"\n2026-12-17 13:15:03,-1,USD,Commission for: Close long position\n2026-12-17 13:15:03,1,EUR,Close long';
  const { trades, skipped } = fromTradingView(csv, "Paper A");
  assert.equal(trades.length, 1);
  assert.equal(skipped, 1);
  assert.equal(trades[0].netPnl, -100);
  assert.equal(trades[0].entry, 27025);
  assert.equal(trades[0].instrument, "MNQ");
  assert.equal(trades[0].contract, "");
  const [exact] = fromTradingView(csv.replace("MNQ1!", "MNQZ6"), "Paper A").trades;
  assert.equal(exact.contract, "MNQZ6");
  assert.equal(normalizeTrade({ ...exact, contract: "" }).contract, "MNQZ6");
  assert.notEqual(trades[0].id, fromTradingView(csv, "Paper B").trades[0].id);
  assert.throws(() => fromTradingView("wrong,file", "Paper"));
});
