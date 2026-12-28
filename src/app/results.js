import { usd } from "./ui.js";
import { isoDate, parseIsoDate } from "../format.js";
import { countsAsTrade } from "../trade.js";

export const periods = [
  { v: "day", l: "Day", title: "Daily P&L" },
  { v: "week", l: "7D", title: "7-day P&L" },
  { v: "month", l: "1M", title: "1-month P&L" },
  { v: "year", l: "1Y", title: "1-year P&L" },
];

// Include the end date. Clamp the prior anniversary before advancing one day.
export function periodStart(end, period) {
  if (!end) return null;
  const d = parseIsoDate(end);
  if (!Number.isFinite(+d) || isoDate(d) !== end) return null;
  if (period === "week") d.setDate(d.getDate() - 6);
  if (period === "month" || period === "year") {
    const day = d.getDate();
    d.setMonth(d.getMonth() - (period === "year" ? 12 : 1), 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last) + 1);
  }
  return isoDate(d);
}

export function resultFacts(trades, { end, period, account = null, demo = false, backtest = false }) {
  const start = periodStart(end, period);
  const preset = periods.find(p => p.v === period);
  if (!start || !preset) return null;
  const rows = trades.filter(t => !!t._bt === backtest && t.date >= start && t.date <= end &&
    (account === null || (t.account || "Live") === account) && Number.isFinite(t.netPnl));
  if (!rows.length) return null;
  const counted = rows.filter(countsAsTrade);
  const total = counted.length;
  const net = rows.reduce((sum, row) => sum + row.netPnl, 0);
  const winRate = total ? 100 * counted.filter(t => t.outcome === "W").length / total : 0;
  const dates = start === end ? end : start + " to " + end;
  const accounts = new Set(rows.map(t => t.account || "Live")).size;
  return {
    symbol: preset.title,
    caption: [demo && "Demo", backtest && "Backtest", dates].filter(Boolean).join(" / "),
    pnl: usd(net),
    metrics: [
      [account === null ? "All accounts" : "Account", String(accounts)],
      ["Trades", String(total)],
      ["Win rate", total ? Math.round(winRate * 10) / 10 + "%" : "N/A"],
      total < rows.length ? ["P&L only", String(rows.length - total)] : ["Trading days", String(new Set(rows.map(t => t.date)).size)],
    ],
  };
}
