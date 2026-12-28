import { parseCsv } from "../csv.js";
import { readBars } from "./candles.js";

const aliases = {
  timestamp: ["timestamp", "tsevent", "datetime", "bartime", "starttime", "opentime", "timeutc", "datetimeutc", "time", "date"],
  open: ["open", "openprc", "openprice", "o"],
  high: ["high", "high1", "highprice", "h"],
  low: ["low", "low1", "lowprice", "l"],
  close: ["close", "trdprc1", "closeprice", "last", "c"],
  date: ["date"], symbol: ["symbol", "ticker", "instrument"],
  contract: ["contract", "contractname"], ric: ["ric"], source: ["source", "provider"],
};
const clean = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const cell = v => ["string","number"].includes(typeof v) ? String(v).trim() : "";

function jsonRows(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw Error("Choose one complete chart JSON file."); }
  const charts = obj?.d?.charts ?? obj?.charts;
  if (charts && (!Array.isArray(charts) || charts.length !== 1))
    throw Error("Export one chart at a time.");
  const chart = charts ? charts[0] : obj;
  const bars = Array.isArray(chart) ? chart : chart?.bars;
  if (!Array.isArray(bars) || !bars.length || !bars[0] || Array.isArray(bars[0]))
    throw Error("Use a JSON array of bar objects or a single chart with bars.");
  const header = Object.keys(bars[0]);
  if (bars.some(row => !row || typeof row !== "object" || ["symbol","contract","source"].some(k =>
    (k in row && !header.includes(k)) || (chart[k] != null && row[k] != null && chart[k] !== row[k]))))
    throw Error("Use one symbol, contract and source per file.");
  for (const key of ["symbol","contract","source"]) {
    if (chart[key] != null && !header.includes(key)) header.push(key);
  }
  if (header.length > 100) throw Error("Choose a file with fewer columns.");
  return { rows:[header, ...bars.map(b => header.map(k => cell(b?.[k] ?? chart[k])))],
    platform: charts ? "Tradovate" : "JSON" };
}

export function inspectBars(input) {
  const text = input.trim();
  if (!text) throw Error("This file is empty.");
  let rows, platform = "CSV", ninja = false;
  if (text.startsWith("{") || text.startsWith("[")) ({ rows, platform } = jsonRows(text));
  else {
    const first = text.split(/[\r\n]/,1)[0];
    const width = d => parseCsv(first,d)[0]?.length || 0;
    const delimiter = [",",";","\t","|"].sort((a,b) => width(b)-width(a))[0];
    rows = parseCsv(text,delimiter);
    if (delimiter === ";" && /^\d{8} \d{6}$/.test(rows[0][0]) && rows[0].length === 6) {
      rows.unshift(["Timestamp","Open","High","Low","Close","Volume"]);
      platform = "NinjaTrader";
      ninja = true;
    }
  }
  const [header, ...body] = rows;
  if (!body.length || header.length < 5 || header.length > 100)
    throw Error("Choose one-minute chart data with a timestamp and four price columns.");
  const names = header.map(clean);
  if (names.includes("tsevent") && (names.includes("instrumentid") || names.includes("publisherid"))) platform = "Databento";
  const map = {};
  for (const [key, options] of Object.entries(aliases))
    map[key] = options.map(x => names.indexOf(x)).find(i => i >= 0) ?? -1;
  if (map.date === map.timestamp) map.date = -1;
  if (map.date >= 0 && !["time","timeutc"].includes(names[map.timestamp])) map.date = -1;
  if (names.some(k => ["fillprice","executionprice","netpnl","realizedpnl"].includes(k)) &&
      ["open","high","low","close"].some(k => map[k] < 0))
    throw Error("This looks like a trade report. Export one-minute chart bars instead.");
  return { header, body, map, platform, ninja, utc:ninja || names[map.timestamp]?.endsWith("utc") };
}

function instant(value, offset) {
  if (/^\d{19}$/.test(value)) {
    if (!value.endsWith("000000")) throw Error("Use whole-minute timestamps.");
    value = value.slice(0,13);
  }
  if (/^\d{10}(?:\d{3})?$/.test(value)) {
    const ms = Number(value) * (value.length === 10 ? 1000 : 1);
    return new Date(ms).toISOString();
  }
  let s = value.replace(/^(\d{4})(\d\d)(\d\d) (\d\d)(\d\d)(\d\d)$/, "$1-$2-$3T$4:$5:$6")
    .replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) /, (_,m,d,y) => y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0")+"T")
    .replace(" ","T").replace(/([+-]\d\d)(\d\d)$/,"$1:$2");
  if (!/^\d{4}-\d\d-\d\dT/.test(s)) throw Error("Use YYYY-MM-DD, US month/day/year, or Unix time.");
  if (!/(Z|[+-]\d\d:\d\d)$/i.test(s)) {
    if (!offset) throw Error("Select the file’s UTC offset. Split local files at daylight saving changes.");
    s += offset;
  }
  return s;
}

export function platformBars(file, trade, options = {}) {
  const { map, body, header } = file;
  const required = ["timestamp","open","high","low","close"];
  if (required.some(k => map[k] < 0)) throw Error("Match the time, open, high, low and close columns.");
  const used = Object.values(map).filter(i=>i>=0);
  if (new Set(used).size !== used.length) throw Error("Choose a different column for each field.");
  const rows = [["Timestamp","Open","High","Low","Close","Symbol","Source"]];
  if (map.contract >= 0) rows[0].push("Contract");
  if (map.ric >= 0) rows[0].push("RIC");
  let symbolContract, firstTicker;
  for (const row of body) {
    if (!row.some(x=>x.trim())) continue;
    if (row.length !== header.length) throw Error("Inconsistent number of columns. Check the delimiter.");
    const get = k => row[map[k]]?.trim() || "";
    const raw = (map.date >= 0 ? get("date")+" " : "") + get("timestamp");
    const stamp = instant(raw, file.utc ? "Z" : options.offset);
    if (/\.\d*[1-9]\d*(?:Z|[+-])/i.test(stamp)) throw Error("Use whole-minute timestamps.");
    const ticker = get("symbol").toUpperCase().replace(/^[A-Z0-9_]+:/,"");
    if (firstTicker !== undefined && ticker !== firstTicker) throw Error("Use one symbol per file.");
    firstTicker = ticker;
    if (map.symbol >= 0 && ticker !== trade.instrument) {
      if (!ticker || ticker !== trade.contract) throw Error("Use the exact traded symbol and expiry. Continuous contracts cannot be substituted.");
      symbolContract = ticker;
    }
    if (map.symbol >= 0 && ticker === trade.contract && map.contract >= 0 && get("contract").toUpperCase() !== ticker)
      throw Error("Symbol and contract columns disagree.");
    const source = map.source >= 0 ? get("source") : options.platform?.trim() || file.platform;
    if (file.platform === "Databento" && ["open","high","low","close"].some(k=>Math.abs(Number(get(k))) > 1e9))
      throw Error("Export decimal prices, not fixed-point integers.");
    const result = [stamp,...required.slice(1).map(get),trade.instrument,source];
    if (map.contract >= 0) result.push(get("contract"));
    if (map.ric >= 0) result.push(get("ric"));
    rows.push(result);
  }
  const end = file.ninja || !!options.end;
  const data = readBars(rows,trade.instrument,end);
  if (/^lse-cme$/i.test(data.source)) data.source = "LSE-CME";
  if (data.source === "LSE-CME" && end) throw Error("London Strategic Edge uses minute starts.");
  if (symbolContract && !data.contract) {
    data.contract = symbolContract;
    data.exact = true;
  }
  if (file.platform === "Databento" || /^databento$/i.test(data.source)) {
    data.source = "Databento";
    if (end) throw Error("Databento OHLCV uses minute starts.");
    if (!data.exact) throw Error("Include the exact contract symbol in the Databento export.");
  }
  if (!data.contract && !options.confirmed) throw Error("Confirm the file matches your traded expiry.");
  if (!data.contract && options.confirmed && trade.contract) data.contract = trade.contract;
  return data;
}
