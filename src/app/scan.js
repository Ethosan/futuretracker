// Reads a trade from the text of a platform screenshot (Tradovate, TopstepX, NinjaTrader, Rithmic, ProjectX).
// The text comes from OCR, so it is messy: this looks for the few things a trade needs and leaves the rest blank.
import { scannedContract } from "../contracts.js";
import { INSTRUMENTS } from "../constants.js";

// Longest first, so MNQ wins over NQ and MGC over GC.
const ROOTS = [...INSTRUMENTS].filter((s) => s !== "XAUUSD").sort((a, b) => b.length - a.length);
const MONTH_CODE = "[FGHJKMNQUVXZ]";

const num = (s) => {
  if (s == null) return null;
  const neg = /^\(.*\)$/.test(s.trim()) || /^-|−/.test(s.trim()) || /-\$|\$-/.test(s);
  const n = Number(String(s).replace(/[^0-9.]/g, ""));
  return isFinite(n) && String(s).match(/\d/) ? (neg ? -n : n) : null;
};

function findInstrument(text) {
  const up = text.toUpperCase();
  for (const r of ROOTS) {
    // MNQH6, MNQ H6, MNQZ2026, MNQ MAR26, /MNQ, MNQ1!
    const re = new RegExp(`(?:^|[^A-Z])\\/?(${r})(?:${MONTH_CODE}\\d{1,4}|\\s+${MONTH_CODE}\\d{1,2}|\\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\\s*\\d{2,4}|1!|\\b)`);
    if (re.test(up)) return r;
  }
  return "";
}

function findSide(text) {
  const t = text.toLowerCase();
  const first = (words) => Math.min(...words.map((w) => {
    const i = t.search(new RegExp(`\\b${w}\\b`));
    return i < 0 ? Infinity : i;
  }));
  const long = first(["long", "buy", "bought", "bot"]);
  const short = first(["short", "sell", "sold", "sld"]);
  if (long === Infinity && short === Infinity) return "";
  return long <= short ? "Long" : "Short";
}

// Prices sit near the instrument's usual level, so a size or a time isn't taken for a price.
const RANGE = { MNQ: [5000, 60000], NQ: [5000, 60000], MES: [1500, 15000], ES: [1500, 15000], M2K: [800, 6000], RTY: [800, 6000], MYM: [15000, 90000], YM: [15000, 90000], MGC: [1000, 9000], GC: [1000, 9000], MCL: [20, 200], CL: [20, 200], SIL: [10, 150], SI: [10, 150] };

function findPrices(text, instrument) {
  const [lo, hi] = RANGE[instrument] || [1, 1e6];
  const out = [];
  // "@ 21,450.25" first: platforms print fills that way.
  for (const m of text.matchAll(/@\s*([0-9][0-9,]*\.?[0-9]*)/g)) {
    const n = num(m[1]);
    if (n != null && n >= lo && n <= hi) out.push(n);
  }
  if (out.length >= 2) return out;
  for (const m of text.matchAll(/(?<![\d$])([0-9]{2,3},?[0-9]{3}(?:\.[0-9]{1,2})|[0-9]{2,5}\.[0-9]{1,2})(?![\d%])/g)) {
    const n = num(m[1]);
    if (n != null && n >= lo && n <= hi && !out.includes(n)) out.push(n);
  }
  return out;
}

function findPnl(text) {
  // A labelled P&L first, then any dollar amount with a sign.
  const labelled = text.match(/(?:p\s*&\s*l|p\/l|pnl|profit|realized|net)[^\n$\d\-−(]{0,20}([\-−(]?\s*\$?\s*[\-−]?[0-9][0-9,]*\.?[0-9]{0,2}\)?)/i);
  if (labelled) return num(labelled[1]);
  const signed = text.match(/([+\-−]\s*\$\s*[0-9][0-9,]*\.?[0-9]{0,2}|\$\s*[\-−][0-9][0-9,]*\.?[0-9]{0,2}|\(\$[0-9][0-9,]*\.?[0-9]{0,2}\))/);
  return signed ? num(signed[1].replace(/^\+/, "")) : null;
}

function findQty(text) {
  const m =
    text.match(/(?:qty|quantity|contracts?|size|filled)\s*[:=]?\s*([0-9]{1,3})\b/i) ||
    text.match(/\b(?:buy|sell|bought|sold|bot|sld|long|short)\s+([0-9]{1,3})\b(?!\.)/i) ||
    text.match(/\b([0-9]{1,3})\s*(?:@|(?:contracts?|lots?)\b)/i);
  return m ? Number(m[1]) : null;
}

function to24(h, m, ap) {
  let hh = Number(h);
  if (ap) {
    const pm = /p/i.test(ap);
    if (pm && hh < 12) hh += 12;
    if (!pm && hh === 12) hh = 0;
  }
  return hh > 23 ? "" : String(hh).padStart(2, "0") + ":" + m;
}

function findTimes(text) {
  return [...text.matchAll(/\b([0-2]?\d):([0-5]\d)(?::[0-5]\d)?\s*(AM|PM|am|pm)?/g)].map((m) => to24(m[1], m[2], m[3])).filter(Boolean);
}

function findDate(text) {
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2}|\d{2})\b/);
  if (us) {
    const y = us[3].length === 2 ? "20" + us[3] : us[3];
    return `${y}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  }
  return "";
}

function findFees(text) {
  const m = text.match(/(?:fees?|commissions?|comm)\s*[:=]?\s*\$?\s*([0-9]+\.?[0-9]{0,2})/i);
  return m ? Number(m[1]) : null;
}

// Returns what it could read, plus how many of the main parts it found, so the app can say when a picture
// didn't look like a trade at all.
export function parseTradeText(raw) {
  const text = String(raw || "").replace(/[|]/g, " ").replace(/[ \t]+/g, " ");
  const instrument = findInstrument(text);
  const dir = findSide(text);
  const prices = findPrices(text, instrument);
  const times = findTimes(text);
  const out = {
    instrument,
    contract: scannedContract(text, instrument),
    dir,
    contracts: findQty(text),
    entry: prices[0] ?? null,
    exit: prices[1] ?? null,
    netPnl: findPnl(text),
    entryTime: times[0] || "",
    exitTime: times[1] || "",
    date: findDate(text),
    fees: findFees(text),
  };
  out.found = ["instrument", "dir", "entry", "exit", "netPnl", "contracts"].filter((k) => out[k] != null && out[k] !== "").length;
  return out;
}
