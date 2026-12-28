import { POINT_VALUE } from "./constants.js";

const roots = Object.keys(POINT_VALUE).sort((a,b) => b.length - a.length).join("|");
const code = "FGHJKMNQUVXZ";
const months = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
const expiry = "([" + code + "]|" + months.join("|") + ") *([0-9]{4}|[0-9]{1,2})";
const symbol = new RegExp("^(?:\\w+:)?/?(" + roots + ")(?: *" + expiry + "|\\d?!|)$", "i");

// Keep the year precision printed by the execution. A continuous ticker has no expiry.
export function executionSymbol(value) {
  const match = symbol.exec(String(value || "").trim().toUpperCase());
  if (!match) return null;
  const [,instrument,month,year] = match;
  const letter = month?.length === 3 ? code[months.indexOf(month)] : month;
  return { instrument, contract: letter && instrument !== "XAUUSD" ? instrument + letter + year : "" };
}

export function scannedContract(text, instrument) {
  if (!instrument || !Object.hasOwn(POINT_VALUE, instrument)) return "";
  const pattern = new RegExp("\\b" + instrument + " *" + expiry + "\\b", "gi");
  const found = new Set(Array.from(text.matchAll(pattern), m => executionSymbol(m[0])?.contract));
  return found.size === 1 ? [...found][0] || "" : "";
}

// Older recorder IDs sometimes contain the original row. Never guess from an opaque ID.
export function recordedContract(raw) {
  if (!String(raw.id).startsWith("closed-")) return "";
  try {
    const [account, key] = JSON.parse(decodeURIComponent(raw.id.slice(7)));
    if (!Array.isArray(key)) return "";
    let original;
    if (account.startsWith("Prop · TradeSystem · ") && key.length === 6) original = key[1];
    if (account.startsWith("Paper · TradingView · ") && key.length === 2) {
      const [,action] = JSON.parse(key[0]);
      original = /^Close (?:long|short) position for symbol (\S+) at price /i.exec(action)?.[1];
    }
    const result = executionSymbol(original);
    return result && result.instrument === raw.instrument ? result.contract : "";
  } catch { return ""; }
}
