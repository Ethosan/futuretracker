import { parseCsv } from "./csv.js";
import { executionSymbol } from "./symbols.js";

// A local report has no UTC offset. Reject both missing and repeated wall times.
export function clock(zone) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const wall = ms => {
    const p = Object.fromEntries(fmt.formatToParts(ms).map(x => [x.type, x.value]));
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  };
  return text => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(20\d\d) (\d{1,2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(text);
    if (!m) return NaN;
    const [,month,day,year,h,min,s,frac=""] = m;
    const base = Date.UTC(+year, month-1, +day, +h, +min, +s);
    if (new Date(base).getUTCDate() !== +day || month < 1 || month > 12 || h > 23 || min > 59 || s > 59) return NaN;
    const offsets = new Set([base-86400000,base+86400000].map(t => wall(t)-t));
    const matches = [...offsets].map(o => base-o).filter(t => wall(t) === base);
    return matches.length === 1 ? matches[0] + Number(frac.padEnd(3,"0")) : NaN;
  };
}

export function amount(text) {
  const m = /^(?:-?\$?|\$-|\$?\()\d{1,3}(?:,\d{3})*(?:\.\d+)?\)?$/.test(text)
    || /^(?:-?\$?|\$-|\$?\()\d+(?:\.\d+)?\)?$/.test(text);
  if (!m || text.includes("(") !== text.endsWith(")")) return NaN;
  return Number(text.replace(/[$,()]/g,"")) * (text.includes("(") ? -1 : 1);
}

const id = value => typeof value === "string" && /^[\w.-]{1,80}$/.test(value);
export function pairKey(r) {
  const key=[r.provider,r.name,r.buyId,r.sellId];
  // Some execution exports number fills separately per contract.
  if(r.provider==="FIFO")key.push(r.symbol);
  return JSON.stringify(key);
}

// Validate at both the extension preview and journal boundary.
export function validPair(r) {
  return r?.kind === "pair" && ["Tradovate","CSV","NinjaTrader","ProjectX","Closed","FIFO"].includes(r.provider)
    && typeof r.name === "string" && /^[\w][\w .-]{0,63}$/.test(r.name)
    && id(r.buyId) && id(r.sellId) && r.buyId !== r.sellId
    && typeof r.symbol === "string" && executionSymbol(r.symbol)?.contract === r.symbol && !!r.symbol
    && Number.isSafeInteger(r.qty) && r.qty > 0 && Number.isFinite(r.pnl)
    && [r.buy,r.sell].every(x => Number.isFinite(x) && x > 0)
    && [r.bought,r.sold].every(x => Number.isSafeInteger(x) && x >= Date.UTC(2000,0) && x < Date.UTC(2101,0))
    && (r.reportedFee===undefined || Number.isFinite(r.reportedFee))
    && r.bought !== r.sold;
}

export function reviewPairs(text, name, zone, provider) {
  if (!zone) throw Error("Choose the time zone shown in the report.");
  if (!/^[\w][\w .-]{0,63}$/.test(name)) throw Error("Enter one account label using letters, digits, spaces, dots, underscores or hyphens.");
  const time = clock(zone);
  const [header,...rows] = parseCsv(text);
  const keys = header?.map(x => x.trim().toLowerCase().replace(/[ _-]/g, "")) || [];
  const accountKeys = ["account","accountid","accountname","accountnumber"].filter(k => keys.includes(k));
  if (accountKeys.some(k => keys.indexOf(k) !== keys.lastIndexOf(k)))
    throw Error("Choose a report with one account column per identifier.");
  const required = "symbol buyfillid sellfillid qty buyprice sellprice pnl boughttimestamp soldtimestamp".split(" ");
  if (required.some(k => keys.indexOf(k) < 0 || keys.indexOf(k) !== keys.lastIndexOf(k)))
    throw Error("Choose a Performance CSV with paired fills. Check the column guide below.");
  const pairs = new Map(), issues = [], accounts = new Set();
  let duplicates = 0;
  if (rows.length > 5000) throw Error("Choose a shorter report with up to 5,000 pairs.");
  rows.forEach((cells,i) => {
    if (cells.every(x => !x.trim())) return;
    const get = key => cells[keys.indexOf(key)]?.trim() || "";
    for (const k of accountKeys) accounts.add(k + ":" + get(k));
    if (get("currency") && get("currency").toUpperCase() !== "USD")
      throw Error("Use a USD report. Other currencies are not converted.");
    const price = k => /^\d+(\.\d+)?$/.test(get(k)) ? Number(get(k)) : NaN;
    const parsed = executionSymbol(get("symbol"));
    const r = {
      kind:"pair", provider, name, symbol:parsed?.contract, instrument:parsed?.instrument,
      buyId:get("buyfillid"), sellId:get("sellfillid"), qty:price("qty"),
      buy:price("buyprice"), sell:price("sellprice"), pnl:amount(get("pnl")),
      bought:time(get("boughttimestamp")), sold:time(get("soldtimestamp")),
    };
    if (cells.length !== keys.length || !validPair(r)) {
      issues.push("Row " + (i+2) + (r.symbol ? " · Check IDs, quantity, prices, P&L and distinct, unambiguous times." : " · Missing or unsupported exact contract."));
      return;
    }
    r.side = r.bought < r.sold ? "Long" : "Short";
    r.observed = Math.max(r.bought,r.sold);
    r.time = new Date(r.observed).toISOString();
    const key = pairKey(r);
    if (pairs.has(key)) {
      if (JSON.stringify(pairs.get(key)) !== JSON.stringify(r)) throw Error("Conflicting values for the same fill IDs. Check row " + (i+2) + ".");
      duplicates++;
      return;
    }
    pairs.set(key,r);
  });
  for (const key of accountKeys)
    if ([...accounts].filter(x => x.startsWith(key+":")).length > 1)
      throw Error("Multiple accounts detected. Export one account at a time.");
  return { pairs:[...pairs.values()], issues, duplicates };
}
