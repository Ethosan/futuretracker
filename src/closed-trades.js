import { executionSymbol } from "./contracts.js";
import "../extension/explorer.js";
import { paperClose } from "../extension/reports.js";
import { validPair } from "../extension/performance.js";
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
  const { instrument, contract } = executionSymbol(symbol) || {};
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
    contract,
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

// Explorer prints an Eastern wall clock without an offset. Reject invalid
// or ambiguous DST hours rather than moving a close to a different session.
const eastern = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function explorerDate(row) {
  const wall = Date.parse(row.day + "T" + row.time + "Z");
  if (!Number.isFinite(wall)) return null;
  const options = [4, 5]
    .map((h) => new Date(wall + h * 3600000))
    .filter((date) => {
      const p = Object.fromEntries(
        eastern.formatToParts(date).map((v) => [v.type, v.value]),
      );
      return (
        p.year + "-" + p.month + "-" + p.day === row.day &&
        p.hour + ":" + p.minute + ":" + p.second === row.time
      );
    });
  return options.length === 1 ? options[0] : null;
}

export function fromRecorder(row) {
  if (!row?.kind) return fromTradeSystem(row);
  if (row.kind === "paper") {
    const { name,time,action,pnl,n } = row;
    const r = paperClose(name,time,action,pnl,n);
    if (!r) return null;
    const trade = close("Paper · TradingView · " + name,r.symbol,r.side,r.qty,pnl,new Date(r.observed),[JSON.stringify([time,action,pnl]),n]);
    if (!trade) return null;
    return { trade:{ ...trade,entry:r.entry,exit:r.exit,exitAt:new Date(r.observed).toISOString(),
      source:"TradingView",notes:"TradingView · Realized close. Separate commissions excluded. Export times treated as local." } };
  }
  if (!validPair(row)) return null;
  const long = row.bought < row.sold;
  const entry = new Date(Math.min(row.bought, row.sold));
  const exit = new Date(Math.max(row.bought, row.sold));
  const account = row.provider + " · " + row.name;
  const trade = close(account, row.symbol, long ? "Long" : "Short", row.qty, row.pnl,
    exit, ["pair", row.symbol, row.buyId, row.sellId]);
  if (!trade) return null;
  Object.assign(trade, {
    entry: long ? row.buy : row.sell,
    exit: long ? row.sell : row.buy,
    entryAt: entry.toISOString(), exitAt: exit.toISOString(),
    entryTime: pad(entry.getHours()) + ":" + pad(entry.getMinutes()),
    source: row.provider,
    notes: row.provider==="FIFO"
      ? "FIFO · Gross USD P&L before fees. Matched from executions."
      : row.provider + " · Reported P&L may exclude fees." +
        (row.reportedFee===undefined?"":" Reported fee: "+row.reportedFee+" USD (no adjustment)."),
  });
  return { trade };
}

// TradeSystem sometimes renders the leg count against the symbol in Trades.
function tableSymbol(printed, qty) {
  if (typeof printed !== "string" || !/\d$/.test(printed) || executionSymbol(printed)) return printed;
  const root = printed.replace(/\d+$/, "");
  const badge = printed.slice(root.length);
  return /^[1-9]\d*$/.test(badge) && Number(badge) >= 2 && Number(badge) <= qty &&
    executionSymbol(root)?.instrument === root ? root : printed;
}

export function fromTradeSystem(row) {
  const name = tradeSystemAccount(row?.name);
  if (!row || !name || !Number.isSafeInteger(row.n) || row.n < 1) return null;
  const date = row.day ? explorerDate(row) : exitDate(row.time, row.observed);
  const symbol = row.day ? row.symbol : tableSymbol(row.symbol, row.qty);
  const key = row.sourceId || [
    row.day ? Math.floor(date?.getTime() / 60000) * 60000 : date?.getTime(),
    symbol,
    String(row.side).toLowerCase(),
    row.qty,
    row.pnl,
    row.n,
  ];
  const trade = close(
    "Prop · TradeSystem · " + name,
    symbol,
    row.side,
    row.qty,
    row.pnl,
    date,
    key,
  );
  if (!trade) return null;
  trade.notes =
    "TradeSystem · " + row.time + " · Reported P&L. Fill prices unavailable.";
  if (row.day)
    trade.notes =
      "TradeSystem / " + row.day + " " + row.time + " ET / Reported P&L.";
  return { trade, stamp: date.getTime() };
}

// A portable history format with the same exit identity as Trade Explorer.
function historyCsv(text) {
  const [header, ...lines] = parseCsv(text);
  if (
    header?.map((s) => s.trim().toLowerCase()).join(",") !==
    "symbol,side,day,time,qty,pnl"
  )
    throw Error("Use the CSV header shown under Supported formats.");
  return lines
    .filter((line) => line.some((cell) => cell.trim()))
    .map((line) => {
      const [symbol, side, day, time, qty, pnl] = line.map((cell) =>
        cell.trim(),
      );
      if (
        line.length !== 6 ||
        !/^\d+$/.test(qty) ||
        !/^[+-]?\d+(?:\.\d{1,2})?$/.test(pnl) ||
        !/^\d{4}-\d\d-\d\d$/.test(day) ||
        !/^\d\d:\d\d:\d\d$/.test(time)
      )
        return null;
      return {
        symbol: symbol.toUpperCase(),
        side: side.toUpperCase(),
        day,
        time,
        qty: Number(qty),
        pnl: Number(pnl),
      };
    });
}

export function pastedTrades(text, name, observed = Date.now(), csv = false) {
  if (!tradeSystemAccount(name))
    throw Error("Enter a single TradeSystem account ID.");
  const items = [],
    seen = new Map();
  const isCsv = csv || /^symbol\s*,\s*side\s*,/i.test(text.trim());
  const explorer = isCsv
    ? historyCsv(text)
    : globalThis.parseTradeExplorer(text);
  if (isCsv || explorer.length) {
    if (!isCsv && /\bExit\s+[a-z]{3}\s+\d/i.test(text))
      throw Error(
        "Put Trade Explorer and legacy Trades rows in separate files.",
      );
    for (const row of explorer) {
      if (!row) continue;
      const key = JSON.stringify([
        row.day,
        row.time.slice(0, 5),
        row.symbol,
        row.side,
        row.qty,
        row.pnl,
      ]);
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      const item = fromTradeSystem({ ...row, name, observed, n });
      if (item) items.push(item);
    }
    if (!items.length)
      throw Error("Check the exit dates, times, amounts and symbols.");
    return {
      items,
      skipped:
        Math.max(explorer.length, (text.match(/Exit\s*\d\d:/gi) || []).length) -
        items.length,
    };
  }
  const rows = text
    .replace(/−/g, "-")
    .split(/(?=\bExit\s+[A-Z][a-z]{2}\s+\d)/i)
    .filter((line) => /^Exit\s/i.test(line) && !/^Exit\s+[^\n]*?\b(?:EST|EDT)\s+Leg\s+\d+\b/i.test(line));
  for (const line of rows) {
    const match =
      /^(Exit .+? (?:EST|EDT)) ([\w:!]+) (\d+) qty (long|short)\b.*?([+-]?\$[\d,]+\.\d{2})/i.exec(
        line.replace(/\s+/g, " "),
      );
    if (!match) continue;
    const [, time, printed, qty, side, amount] = match;
    const symbol = tableSymbol(printed, Number(qty));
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
      "Paste complete Trade Explorer rows or Trades rows with EST or EDT. Calendar totals cannot be imported.",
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
