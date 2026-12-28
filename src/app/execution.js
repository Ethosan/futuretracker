import { exitDate, explorerDate, pastedTrades } from "../closed-trades.js";
import { onTradingDay } from "../import-history.js";
import { executionSymbol } from "../contracts.js";
import { isoLocal, tradingDayOf } from "./market.js";
import { POINT_VALUE } from "../../extension/symbols.js";

export const displayPrice = price => Number(price).toLocaleString("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 2
});

export function parseExecution(text, account) {
  const lines = text.replace(/\u2212/g, "-").split(/[\n\t]/).map(s => s.trim()).filter(Boolean);
  const starts = lines.filter(s => /^Entry [A-Z][a-z]{2} \d/.test(s));
  if (starts.length !== 1) throw Error("Paste one Execution section including the Entry date and time.");
  const start = starts[0];
  const entered = exitDate(start.replace(/^Entry/, "Exit"), Date.now());
  if (!entered || !/, \d{4},? /.test(start)) throw Error("Include the year and EST or EDT in the entry time.");
  const block = lines.slice(lines.indexOf(start) + 1);
  const field = label => {
    const index = block.indexOf(label);
    return index < 0 ? "" : block[index + 1] || "";
  };
  const number = label => {
    const value = field(label).replace(/\$/g,"").replace(/^\((.+)\)$/, "-$1");
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) throw Error("Check " + label + " in the Execution section.");
    return Number(value.replaceAll(",", ""));
  };
  const symbol = executionSymbol(field("Symbol"));
  const side = field("Direction").toUpperCase();
  const qty = number("Quantity"), entry = number("Entry"), exit = number("Exit"), pnl = number("P&L");
  if (!symbol || !["LONG","SHORT"].includes(side) || !Number.isSafeInteger(qty) || qty < 1 ||
      ![entry,exit,pnl].every(Number.isFinite) || entry <= 0 || exit <= 0)
    throw Error("Check the symbol, direction, quantity and prices.");
  const wall = new Date(entered.getTime() - (start.endsWith("EDT") ? 4 : 5) * 3600000);
  const day = wall.toISOString().slice(0,10), time = wall.toISOString().slice(11,19);
  if (+explorerDate({day,time}) !== +entered) throw Error("Check the Eastern time zone for this date.");
  const replay = text.match(/(\d\d:\d\d:\d\d)\s*(?:→|->)\s*(\d\d:\d\d:\d\d)\s*ET\b/);
  let closed;
  if (replay) {
    const exitDay = replay[2] < time ? new Date(+wall + 86400000).toISOString().slice(0,10) : day;
    closed = explorerDate({day:exitDay,time:replay[2]});
    if (!closed || replay[1] !== time) throw Error("Check that the replay times belong to this execution.");
  }
  const local = isoLocal(closed || entered);
  const gross = (exit-entry) * qty * POINT_VALUE[symbol.instrument] * (side === "LONG" ? 1 : -1);
  const optional = label => !field(label) || /^[—–-]$/.test(field(label)) ? "" : String(number(label));
  const stats = lines.flatMap((line,i) => /^(Favorable excursion · MFE|Adverse excursion · MAE|Move captured at exit|Giveback from best|Time favorable|Time adverse|Time to best observed price|Time to worst observed price|Recorded ticks during trade|Exit fills in review)$/.test(line)
    && /^[\d.,% smh]+(?: pts)?$/.test(lines[i+1]) ? [line + " " + lines[i+1]] : []);
  return {
    ...symbol, account, id:"execution-" + encodeURIComponent(JSON.stringify([account,+entered,symbol.instrument,side,qty,entry,exit])),
    date:tradingDayOf(local.slice(0,10),local.slice(11,16)),
    entryAt:isoLocal(entered), exitAt:closed ? isoLocal(closed) : "",
    entryTime:isoLocal(entered).slice(11,16), exitTime:closed ? local.slice(11,16) : "",
    contracts:String(qty), dir:side === "LONG" ? "Long" : "Short",
    entry:String(entry), exit:String(exit), stop:optional("Stop"), target:optional("Target"),
    netPnl:pnl, grossPnl:gross.toFixed(2), source:"TradeSystem",
    notes:["TradeSystem · Reported P&L", start, replay?.[0], ...stats].filter(Boolean).join("\n")
  };
}

export function sameExecution(a,b) {
  return a.id === b.id || (a.account === b.account && a.instrument === b.instrument &&
    a.dir === b.dir && +a.contracts === +b.contracts && (
      (a.entryAt && Date.parse(a.entryAt) === Date.parse(b.entryAt)) ||
      (b.exitTime && a.date === b.date && a.exitTime?.slice(0,5) === b.exitTime && +a.netPnl === b.netPnl)
    ));
}

// A Trades page has a close time and reported result, never an inferred entry.
export function parseTradePaste(text, account, observed = Date.now()) {
  if (!/\bExit\s+[A-Za-z]{3}\s+\d/.test(text))
    return { trades:[parseExecution(text,account)], page:false };
  if (/\bEntry\s+[A-Za-z]{3}\s+\d/.test(text))
    throw Error("Paste a Trades page or one execution at a time.");
  const headers = [...text.matchAll(/([^\r\n|]+?)\s*\|\s*([\w-]{6,64})\b/g)];
  const footers = [...text.matchAll(/Showing\s+([\d,]+)\s*[–-]\s*([\d,]+)\s+of\s+([\d,]+)\s+trades/gi)];
  if (footers.length > 1 || headers.length > 1) throw Error("Paste one page from one account at a time.");
  const source = headers[0]?.[2] || "manual";
  const {items,skipped} = pastedTrades(text,source,observed);
  const footer = footers[0];
  const expected = footer && Number(footer[2].replaceAll(",","")) - Number(footer[1].replaceAll(",","")) + 1;
  if (skipped || (footer && items.length !== expected))
    throw Error("Read " + items.length + " of " + (expected || items.length+skipped) + " trades. Copy the complete page, including every exit and P&L.");
  const trades = items.map(({trade,stamp})=>{
    const t=onTradingDay({...trade,exitAt:isoLocal(new Date(stamp))});
    const [,key]=JSON.parse(decodeURIComponent(t.id.slice(7)));
    t.account=account;
    t.id="closed-"+encodeURIComponent(JSON.stringify([account,key]));
    return t;
  });
  return {page:true,trades,source:headers[0]?.[0].replace(/\s+/g," ").trim(),range:footer?.[0]};
}

export function newExecutions(trades, saved) {
  const matched=new Set();
  return trades.filter(t=>{
    const index=saved.findIndex((a,i)=>!matched.has(i) && sameExecution(a,t));
    if(index<0)return true;
    matched.add(index);
    return false;
  });
}
