// Market clock: is CME futures trading open, and how long until New York's 9:30 open or its close.
// Full-day closures only; early closes on half days are not modelled.

// US market holidays worked out from their rules, so the calendar never runs out.
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const nthWeekday = (y, m, dow, n) => {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return ymd(y, m, 1 + ((dow - first + 7) % 7) + (n - 1) * 7);
};
const lastWeekday = (y, m, dow) => {
  const last = new Date(Date.UTC(y, m, 0));
  return ymd(y, m, last.getUTCDate() - ((last.getUTCDay() - dow + 7) % 7));
};
// A Saturday holiday is kept on Friday, a Sunday one on Monday.
const observed = (y, m, d) => {
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const t = new Date(Date.UTC(y, m - 1, d + (dow === 6 ? -1 : dow === 0 ? 1 : 0)));
  return t.toISOString().slice(0, 10);
};
// Good Friday: two days before Easter Sunday (anonymous Gregorian algorithm).
const goodFriday = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day - 2)).toISOString().slice(0, 10);
};
const memo = new Map();
function holidays(y) {
  if (memo.has(y)) return memo.get(y);
  // New Year's Day on a Saturday is not moved back into December.
  const ny = new Date(Date.UTC(y, 0, 1)).getUTCDay() === 6 ? null : observed(y, 1, 1);
  const cme = [ny, goodFriday(y), observed(y, 12, 25)].filter(Boolean);
  const nyse = [...cme, nthWeekday(y, 1, 1, 3), nthWeekday(y, 2, 1, 3), lastWeekday(y, 5, 1), observed(y, 6, 19), observed(y, 7, 4), nthWeekday(y, 9, 1, 1), nthWeekday(y, 11, 4, 4)];
  const out = { cme: new Set(cme), nyse: new Set(nyse) };
  memo.set(y, out);
  return out;
}
export const cmeClosed = (day) => holidays(Number(day.slice(0, 4))).cme.has(day);
export const nyseClosed = (day) => holidays(Number(day.slice(0, 4))).nyse.has(day);

const fmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
});

// New York's wall clock at a moment.
export function nyClock(at = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return { day, mins, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), offset: Math.round((wall - at.getTime()) / 60000) };
}

// The moment a New York wall-clock time happens on a given day.
function nyMoment(day, mins, near) {
  const [y, m, d] = day.split("-").map(Number);
  let guess = Date.UTC(y, m - 1, d, 0, mins) - nyClock(near).offset * 60000;
  guess -= (nyClock(new Date(guess)).offset - nyClock(near).offset) * 60000;
  return new Date(guess);
}

// The futures trading day a moment belongs to. CME's day runs from 6 PM to 5 PM New York time, so a
// trade at 7 PM New York, or 8 AM in Singapore, counts toward the next New York day.
export function sessionDay(at = new Date()) {
  const c = nyClock(at);
  return c.mins >= 18 * 60 ? addDays(c.day, 1) : c.day;
}

const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// "session" (the default) dates trades and "today" by the futures session; "device" uses this phone's calendar.
let dayMode = "session";
export const setDayMode = (mode) => (dayMode = mode === "device" ? "device" : "session");
export const getDayMode = () => dayMode;
export const tradingToday = (at = new Date()) => (dayMode === "device" ? localDay(at) : sessionDay(at));

// The trading day for a date and time read on this device, like an exit at 01:30 on the 26th in Singapore.
export function tradingDayOf(date, time) {
  if (dayMode === "device" || !date || !time) return date;
  const at = new Date(`${date}T${time.length === 5 ? time + ":00" : time}`);
  return isNaN(at) ? date : sessionDay(at);
}

// The moment a time on this device's clock happened within a trading day. In session mode the trading
// day can start the evening before (in New York) or end the morning after (in Asia), so look either side.
export function momentIn(day, time) {
  if (!day || !time) return null;
  const t = time.length === 5 ? time + ":00" : time;
  const at = (d) => {
    const x = new Date(`${d}T${t}`);
    return isNaN(x) ? null : x;
  };
  if (dayMode === "session") for (const k of [0, 1, -1]) {
    const x = at(addDays(day, k));
    if (x && sessionDay(x) === day) return x;
  }
  return at(day);
}

// "2026-03-19T10:58:00+08:00": a moment written in this device's time with its offset.
export function isoLocal(d) {
  if (!d || isNaN(d)) return "";
  const off = -d.getTimezoneOffset();
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  const local = new Date(d.getTime() + off * 60000).toISOString().slice(0, 19);
  return local + (off >= 0 ? "+" : "-") + pad(off / 60) + ":" + pad(off % 60);
}

const addDays = (day, n) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Futures: Sunday 6 PM to Friday 5 PM New York time, with a break from 5 to 6 PM each weekday.
export function futuresStatus(at = new Date()) {
  const c = nyClock(at);
  if (cmeClosed(c.day)) return { state: "closed", label: "Futures closed for the holiday" };
  if (c.dow === 6 || (c.dow === 0 && c.mins < 18 * 60) || (c.dow === 5 && c.mins >= 17 * 60)) return { state: "closed", label: "Futures closed for the weekend" };
  if (c.mins >= 17 * 60 && c.mins < 18 * 60) return { state: "break", label: "Futures on their daily break" };
  return { state: "open", label: "Futures open" };
}

// The New York stock session: counting down to 9:30, or the time left until 4 PM.
export function nySession(at = new Date()) {
  const c = nyClock(at);
  const tradingDay = (day) => {
    const dow = new Date(day + "T12:00:00Z").getUTCDay();
    return dow > 0 && dow < 6 && !nyseClosed(day);
  };
  if (tradingDay(c.day) && c.mins >= 570 && c.mins < 960) {
    const close = nyMoment(c.day, 960, at);
    return { open: true, until: close, ms: close - at };
  }
  let day = c.day;
  if (!tradingDay(day) || c.mins >= 570) do day = addDays(day, 1); while (!tradingDay(day));
  const open = nyMoment(day, 570, at);
  return { open: false, until: open, ms: open - at };
}

// "2h 05m", "3d 4h" or "12m".
export function span(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m >= 48 * 60) return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
  if (m >= 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  return `${m}m`;
}

// A day the New York market trades (weekdays, not exchange holidays).
export function isTradingDay(day) {
  const dow = new Date(day + "T12:00:00Z").getUTCDay();
  return dow > 0 && dow < 6 && !nyseClosed(day);
}

// The trading day that is n trading days after a day (n = 0 is the next one on or after it).
export function addTradingDays(day, n) {
  let d = day;
  while (!isTradingDay(d)) d = addDays(d, 1);
  for (let i = 0; i < n; i++) do d = addDays(d, 1); while (!isTradingDay(d));
  return d;
}
