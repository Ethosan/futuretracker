import { parseCsv } from "./csv.js";
import { outcomeOf } from "./trade.js";

const pad = (n) => String(n).padStart(2, "0");

export function exitDate(time, observed) {
  const m =
    /^Exit\s+([a-z]{3}) (\d{1,2}), (?:([0-9]{4}),? )?(\d{1,2}):(\d{2})(?::(\d{2}))? (AM|PM) (EST|EDT)$/i.exec(
      time,
    );
  if (!m || !Number.isFinite(observed)) return null;
  const month = "jan feb mar apr may jun jul aug sep oct nov dec"
    .split(" ")
    .indexOf(m[1].toLowerCase());
  if (month < 0 || +m[4] < 1 || +m[4] > 12 || +m[5] > 59 || +m[6] > 59)
    return null;
  let year = Number(m[3]) || new Date(observed).getUTCFullYear();
  const hour = (+m[4] % 12) + (m[7].toUpperCase() === "PM" ? 12 : 0);
  const offset = m[8].toUpperCase() === "EDT" ? 4 : 5;
  const stamp = () =>
    Date.UTC(year, month, +m[2], hour + offset, +m[5], +(m[6] || 0));
  if (!m[3] && stamp() > observed + 86400000) year--;
  if (new Date(Date.UTC(year, month, +m[2])).getUTCMonth() !== month)
    return null;
  return new Date(stamp());
}

function close(account, symbol, side, qty, pnl, date, key) {
  const instrument =
    /^(?:\w+:)?(MNQ|MES|MGC|XAUUSD)(?:[FGHJKMNQUVXZ]\d{1,4}|\d!|!)?$/i
      .exec(symbol)?.[1]
      ?.toUpperCase();
  if (
    !instrument ||
    !/^(long|short)$/i.test(side) ||
    !Number.isSafeInteger(qty) ||
    qty < 1 ||
    !Number.isFinite(pnl) ||
    !Number.isFinite(date?.getTime())
  )
    return null;
  return {
    id: "closed-" + encodeURIComponent(JSON.stringify([account, key])),
    account,
    instrument,
    contracts: qty,
    dir: /long/i.test(side) ? "Long" : "Short",
    date: [
      date.getFullYear(),
      pad(date.getMonth() + 1),
      pad(date.getDate()),
    ].join("-"),
    exitTime: pad(date.getHours()) + ":" + pad(date.getMinutes()),
    netPnl: pnl,
    outcome: outcomeOf(pnl),
  };
}

// A picker may display "Plan name | identifier" while the row has only the ID.
function tradeSystemAccount(value) {
  if (typeof value !== "string") return "";
  const label = value.trim().replace(/^Account\s*:\s*/i, "");
  if (/^(all|combined|multiple|select|choose)\b/i.test(label)) return "";
  const name = label.replace(/^[\w .#()·/-]+\|\s*([\w-]{6,64})$/, "$1");
  return /^[\w][\w .#()/-]{0,63}$/.test(name) &&
    !/^(?:all|accounts?|live|prop|demo)$/i.test(name)
    ? name
    : "";
}

export function fromTradeSystem(row) {
  const name = tradeSystemAccount(row?.name);
  if (!row || !name || !Number.isSafeInteger(row.n) || row.n < 1) return null;
  const date = exitDate(row.time, row.observed);
  const key = row.sourceId || [
    date?.getTime(),
    row.symbol,
    String(row.side).toLowerCase(),
    row.qty,
    row.pnl,
    row.n,
  ];
  const trade = close(
    "Prop · TradeSystem · " + name,
    row.symbol,
    row.side,
    row.qty,
    row.pnl,
    date,
    key,
  );
  if (!trade) return null;
  trade.notes =
    "TradeSystem · " + row.time + " · Reported P&L. Fill prices unavailable.";
  return { trade, stamp: date.getTime() };
}

export function pastedTrades(text, name, observed = Date.now()) {
  if (!tradeSystemAccount(name))
    throw Error("Enter a single TradeSystem account ID.");
  const items = [],
    seen = new Map();
  const rows = text
    .split(/(?=\bExit\s+[A-Z][a-z]{2}\s+\d)/i)
    .filter((line) => /^Exit\s/i.test(line));
  for (const line of rows) {
    const match =
      /^(Exit .+? (?:EST|EDT)) ([\w:!]+) (\d+) qty (long|short)\b.*?([+-]?\$[\d,]+\.\d{2})/i.exec(
        line.replace(/\s+/g, " "),
      );
    if (!match) continue;
    const [, time, symbol, qty, side, amount] = match;
    const pnl = Number(amount.replace(/[$,]/g, ""));
    const key = JSON.stringify([time, symbol, qty, side, pnl]);
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    const item = fromTradeSystem({
      name,
      time,
      observed,
      symbol,
      qty: +qty,
      side,
      pnl,
      n,
    });
    if (item) items.push(item);
  }
  if (!items.length)
    throw Error(
      "No supported closes found. Include the Exit time with EST or EDT, quantity and dollar result.",
    );
  return { items, skipped: rows.length - items.length };
}

// English TradingView Paper Trading Balance History. Each close is a separate realization.
export function fromTradingView(text, name) {
  if (!/^[\w][\w .#()/-]{0,63}$/.test(name))
    throw Error("Enter a distinct paper account name.");
  const [header = [], ...data] = parseCsv(text);
  const columns = [
    "time",
    "action",
    "realized p&l (value)",
    "realized p&l (currency)",
  ].map((label) => header.findIndex((h) => h.trim().toLowerCase() === label));
  if (columns.includes(-1))
    throw Error(
      "Choose an English TradingView Balance History CSV with time, action, P&L and currency.",
    );
  const trades = [],
    seen = new Map();
  let skipped = 0;
  for (const row of data) {
    const [time, action, value, currency] = columns.map(
      (i) => row[i]?.trim() || "",
    );
    if (!/^Close /i.test(action)) continue;
    const m =
      /^Close (long|short) position for symbol (\S+) at price ([\d.,]+) for ([\d,]+) (?:units|contracts)\. Position AVG Price was ([\d.,]+)/i.exec(
        action,
      );
    const t = /^(\d{4}-\d{2}-\d{2})[ T](\d\d:\d\d(?::\d\d)?)$/.exec(time);
    const pnl = Number(
      value.replace(/[$,\s]/g, "").replace(/^\((.+)\)$/, "-$1"),
    );
    if (!m || !t || !value || currency !== "USD") {
      skipped++;
      continue;
    }
    const date = new Date(t[1] + "T" + t[2]);
    const key = JSON.stringify([time, action, pnl]);
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    const trade = close(
      "Paper · TradingView · " + name,
      m[2],
      m[1],
      Number(m[4].replaceAll(",", "")),
      pnl,
      date,
      [key, n],
    );
    const price = (s) => Number(s.replaceAll(",", "").replace(/\.$/, ""));
    if (!trade || trade.date !== t[1] || !price(m[3]) || !price(m[5])) {
      skipped++;
      continue;
    }
    trades.push({
      ...trade,
      entry: price(m[5]),
      exit: price(m[3]),
      notes:
        "TradingView · Realized close. Separate commissions excluded. Export times treated as local.",
    });
  }
  return { trades, skipped };
}
