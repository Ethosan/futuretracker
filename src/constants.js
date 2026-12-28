// Fixed lists: sheet columns, instruments and their $ per point, sessions, strategies, mistakes, time zones.
// What Google sign-in asks for. "openid" lets Google tell Floe's server which account a token belongs to:
// without it the token has no account id and Floe cloud refuses every request. "drive.file" is the sheet.
export const GOOGLE_SCOPES = "openid https://www.googleapis.com/auth/drive.file";

export const COLUMNS = [
  "id",
  "date",
  "entryTime",
  "instrument",
  "account",
  "dir",
  "session",
  "marketCondition",
  "contracts",
  "entry",
  "stop",
  "target",
  "rr",
  "ticksRisk",
  "catalyst",
  "strat",
  "ct",
  "thesis",
  "conf",
  "emo",
  "exit",
  "exitTime",
  "managedStop",
  "grossPnl",
  "commission",
  "netPnl",
  "outcome",
  "post",
  "right",
  "lesson",
  "mistake",
  "chart",
  "notes",
  "gamble",
  "location",
  "entryAt",
  "exitAt",
  "adherence",
  "grade",
  "backtest",
  "signals",
  "contract",
  "excludeFromStats",
];

// Dollars per one point move, per contract. Micros first, then the full-size contracts.
import { POINT_VALUE } from "../extension/symbols.js";
export { POINT_VALUE };
// Micro contracts, which firms count separately from minis.
export const MICROS = new Set(["MES", "MNQ", "MGC", "M2K", "MYM", "MCL", "SIL"]);

export const INSTRUMENTS = Object.keys(POINT_VALUE);

export const SESSIONS = ["Asia", "London", "NY AM", "NY PM", "Overnight"];

export const STRATEGIES = [
  "ORB",
  "VWAP reclaim",
  "VWAP rejection",
  "Trend continuation",
  "Mean reversion",
  "Breakout",
  "Fade/reversal",
  "Support/resistance",
  "News/macro play",
  "Gap fill",
  "ICT/SMC",
  "Vectors",
  "Scalp",
];

// The signals that can trigger a trade, as a new journal starts with them. You add your own and remove these.
export const SIGNALS = ["QQQ 0DTE put/call", "Breakout channel", "CVD absorption", "Order flow", "Support/resistance"];

export const MISTAKES = [
  "Moved stop",
  "Chased entry",
  "Oversized",
  "Held too long",
  "Exited early",
  "No clear setup",
  "Revenge trade",
  "FOMO entry",
  "Overtraded",
  "Broke rules",
  "Entered early",
  "Hesitated",
  "Ignored daily limit",
  "None",
];

export const OUTCOMES = [
  {
    value: "W",
    label: "Win",
    cls: "win",
  },
  {
    value: "L",
    label: "Loss",
    cls: "loss",
  },
  {
    value: "BE",
    label: "BE",
    cls: "be",
  },
];

export const TIMEZONES = [
  ["Local (device default)", ""],
  ["UTC", "UTC"],
  ["Singapore / HKT (UTC+8)", "Asia/Singapore"],
  ["Tokyo (UTC+9)", "Asia/Tokyo"],
  ["Sydney (UTC+10/11)", "Australia/Sydney"],
  ["Dubai (UTC+4)", "Asia/Dubai"],
  ["London (UTC+0/1)", "Europe/London"],
  ["Paris / Frankfurt (UTC+1/2)", "Europe/Paris"],
  ["New York (UTC-5/4)", "America/New_York"],
  ["Chicago (UTC-6/5)", "America/Chicago"],
  ["Los Angeles (UTC-8/7)", "America/Los_Angeles"],
];

export const REFRESH_AFTER_MS = 60000;
