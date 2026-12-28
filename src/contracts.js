import { POINT_VALUE, executionSymbol, expiry } from "../extension/symbols.js";
export { executionSymbol };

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
    if (key.length === 4 && key[0] === "pair") original = key[1];
    if (account.startsWith("Prop · TradeSystem · ") && key.length === 6) original = key[1];
    if (account.startsWith("Paper · TradingView · ") && key.length === 2) {
      const [,action] = JSON.parse(key[0]);
      original = /^Close (?:long|short) position for symbol (\S+) at price /i.exec(action)?.[1];
    }
    const result = executionSymbol(original);
    return result && result.instrument === raw.instrument ? result.contract : "";
  } catch { return ""; }
}
