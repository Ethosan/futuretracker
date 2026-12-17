// Shared by the isolated watcher and the journal's paste import.
// Only accept a complete Trade Explorer row, never calendar or spotlight totals.
globalThis.parseTradeExplorer = function (text) {
  const normalized = text.replace(/[−–]/g, "-").replace(/\s+/g, " ").trim();
  const pattern =
    /\b([\w:!]+)\s+(long|short)\s*[·•-]?\s*(\d{4}-\d\d-\d\d)\s+(\d\d:\d\d:\d\d)\s+Exit\s*(\d\d:\d\d:\d\d)\s+(\d+)\s+contracts?\s+(?:(?:\d+[hms]\s*)+|—)\s*([\d,]+(?:\.\d+)?)(?:\s*→\s*|\s+)([\d,]+(?:\.\d+)?)\s+(?:[^$+\-\d]{1,64}\s+)?([+-]?\s*\$[\d,]+\.\d\d)(?!\d)/gi;
  return Array.from(normalized.matchAll(pattern), (match) => {
    const [, symbol, side, day, entry, time, qty, , , amount] = match;
    return {
      symbol: symbol.toUpperCase(),
      side: side.toUpperCase(),
      day,
      entry,
      time,
      qty: Number(qty),
      pnl: Number(amount.replace(/[$,\s]/g, "")),
    };
  });
};
