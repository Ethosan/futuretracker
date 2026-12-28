export const POINT_VALUE = {
  MES: 5,
  MNQ: 2,
  MGC: 10,
  M2K: 5,
  MYM: 0.5,
  MCL: 100,
  SIL: 1000,
  ES: 50,
  NQ: 20,
  GC: 100,
  RTY: 50,
  YM: 5,
  CL: 1000,
  SI: 5000,
  XAUUSD: 1,
};
const roots = Object.keys(POINT_VALUE).sort((a,b) => b.length - a.length).join("|");
const code = "FGHJKMNQUVXZ";
const months = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
export const expiry = "([" + code + "]|" + months.join("|") + ") *([0-9]{4}|[0-9]{1,2})";
const symbol = new RegExp("^(?:\\w+:)?/?(" + roots + ")(?: *" + expiry + "|\\d?!|)$", "i");

// Keep the year precision printed by the execution. A continuous ticker has no expiry.
export function executionSymbol(value) {
  const match = symbol.exec(String(value || "").trim().toUpperCase());
  if (!match) return null;
  const [,instrument,month,year] = match;
  const letter = month?.length === 3 ? code[months.indexOf(month)] : month;
  return { instrument, contract: letter && instrument !== "XAUUSD" ? instrument + letter + year : "" };
}
