// Market clock: is CME futures trading open, and how long until New York's 9:30 open or its close.
// Knows full-day holidays, the 1 PM early closes, and CME's shortened holiday sessions for index futures.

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
  const names = new Map();
  const add = (d, n) => d && names.set(d, n);
  add(ny, "New Year's Day"); add(goodFriday(y), "Good Friday"); add(observed(y, 12, 25), "Christmas");
  const cme = [ny, goodFriday(y), observed(y, 12, 25)].filter(Boolean);
  const other = [[nthWeekday(y, 1, 1, 3), "Martin Luther King Jr. Day"], [nthWeekday(y, 2, 1, 3), "Presidents' Day"], [lastWeekday(y, 5, 1), "Memorial Day"],
    [observed(y, 6, 19), "Juneteenth"], [observed(y, 7, 4), "Independence Day"], [nthWeekday(y, 9, 1, 1), "Labor Day"], [nthWeekday(y, 11, 4, 4), "Thanksgiving"]];
  for (const [d, n] of other) add(d, n);
  const nyse = [...cme, ...other.map(([d]) => d)];
  // Early closes at 1 PM New York: the day after Thanksgiving, and July 3 and Christmas Eve when they fall Monday to Thursday.
  const early = new Map();
  const thanks = nthWeekday(y, 11, 4, 4);
  early.set(new Date(Date.parse(thanks + "T12:00:00Z") + 864e5).toISOString().slice(0, 10), "the day after Thanksgiving");
  for (const [m, d, n] of [[7, 3, "the day before Independence Day"], [12, 24, "Christmas Eve"]]) {
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (dow >= 1 && dow <= 4) early.set(ymd(y, m, d), n);
  }
  const out = { cme: new Set(cme), nyse: new Set(nyse), early, names };
  memo.set(y, out);
  return out;
}
const hol = (day) => holidays(Number(day.slice(0, 4)));
export const cmeClosed = (day) => hol(day).cme.has(day);
export const nyseClosed = (day) => hol(day).nyse.has(day);
export const holidayName = (day) => hol(day).names.get(day) || hol(day).early.get(day) || "";

// How a New York calendar day trades. Times are minutes after midnight New York time.
// Index futures (ES, NQ and their micros) close at 1 PM on stock-market holidays they still trade,
// and at 1:15 PM on the stock market's half days.
export function dayPlan(day) {
  const dow = new Date(day + "T12:00:00Z").getUTCDay();
  const h = hol(day);
  const weekend = dow === 0 || dow === 6;
  const plan = { day, name: holidayName(day), weekend, stocks: "open", stocksClose: 960, futures: "open", futuresClose: 1020 };
  if (weekend) return { ...plan, stocks: "closed", futures: "closed" };
  if (h.cme.has(day)) return { ...plan, stocks: "closed", futures: "closed" };
  if (h.nyse.has(day)) return { ...plan, stocks: "closed", futures: "short", futuresClose: 780 };
  if (h.early.has(day)) return { ...plan, stocks: "early", stocksClose: 780, futures: "short", futuresClose: 795 };
  return plan;
}

// The next days that are not ordinary trading days (holidays and half days), from a day on.
export function upcomingClosures(from, n = 4) {
  const out = [];
  let d = from;
  for (let i = 0; i < 400 && out.length < n; i++, d = addDays(d, 1)) {
    const p = dayPlan(d);
    if (!p.weekend && (p.stocks !== "open" || p.futures !== "open")) out.push(p);
  }
  return out;
}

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

// New York's wall clock at a moment, read the slow way through Intl.
function nyClockIntl(at) {
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  const mins = Number(p.hour) * 60 + Number(p.minute);
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return { day, mins, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday), offset: Math.round((wall - at.getTime()) / 60000) };
}

// Asking Intl is slow (several microseconds a call), and every trade asks once or twice. New York's offset from UTC
// changes at most once a day and only on the hour (daylight saving starts and ends at 2 AM local), so look it up
// once per UTC day, or per hour on the two days a year it changes, and do the rest with plain date arithmetic.
const HOUR = 3600000;
const DAY = 24 * HOUR;
const nyOffsets = new Map();
const intlOffset = (ms) => nyClockIntl(new Date(ms)).offset;
function nyOffset(ms) {
  const d = Math.floor(ms / DAY);
  let off = nyOffsets.get(d);
  if (off === undefined) {
    const start = intlOffset(d * DAY);
    off = start === intlOffset(d * DAY + DAY - 60000) ? start : null;
    if (nyOffsets.size > 20000) nyOffsets.clear();
    nyOffsets.set(d, off);
  }
  return off ?? intlOffset(Math.floor(ms / HOUR) * HOUR);
}
const pad2 = (n) => (n < 10 ? "0" : "") + n;

// New York's wall clock at a moment.
export function nyClock(at = new Date()) {
  const ms = at.getTime();
  if (!Number.isFinite(ms)) return nyClockIntl(at);
  // New York's wall clock to the minute, written as if it were UTC.
  const wall = Math.floor((ms + nyOffset(ms) * 60000) / 60000) * 60000;
  const w = new Date(wall);
  const y = w.getUTCFullYear();
  if (y < 1000 || y > 9999) return nyClockIntl(at);
  return { day: `${y}-${pad2(w.getUTCMonth() + 1)}-${pad2(w.getUTCDate())}`, mins: w.getUTCHours() * 60 + w.getUTCMinutes(), dow: w.getUTCDay(), offset: Math.round((wall - ms) / 60000) };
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
// Remembered per day and time (as a number, so callers still get their own Date), because Home, Insights and the
// habit spotter each ask again for every trade on every redraw.
const moments = new Map();
const zoneRef = new Date(0);
let zoneSeen = zoneRef.getTimezoneOffset();
export function momentIn(day, time) {
  if (!day || !time) return null;
  // A phone that travels to another time zone reads the same day and time as another moment.
  const zone = zoneRef.getTimezoneOffset();
  if (zone !== zoneSeen) {
    zoneSeen = zone;
    moments.clear();
  }
  const key = dayMode + day + time;
  let ms = moments.get(key);
  if (ms === undefined) {
    ms = findMoment(day, time)?.getTime() ?? null;
    if (moments.size > 50000) moments.clear();
    moments.set(key, ms);
  }
  return ms == null ? null : new Date(ms);
}
function findMoment(day, time) {
  const t = time.length === 5 ? time + ":00" : time;
  const at = (d) => {
    const x = new Date(`${d}T${t}`);
    return isNaN(x) ? null : x;
  };
  if (dayMode === "session") for (const k of [0, 1, -1]) {
    const x = at(k ? addDays(day, k) : day);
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

// Remembered, since the same few hundred trading days come up for every trade on them.
const shifted = new Map();
const addDays = (day, n) => {
  const key = day + "|" + n;
  let out = shifted.get(key);
  if (out === undefined) {
    const d = new Date(day + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    out = d.toISOString().slice(0, 10);
    if (shifted.size > 20000) shifted.clear();
    shifted.set(key, out);
  }
  return out;
};

// Futures: Sunday 6 PM to Friday 5 PM New York time, with a break from 5 to 6 PM each weekday. The session
// for a day opens at 6 PM the evening before, unless that day is a weekend or a CME holiday, and on short
// days it ends at 1 PM or 1:15 PM. Returns the state, a label, and when it next changes.
export function futuresStatus(at = new Date()) {
  const c = nyClock(at);
  const tradeDay = c.mins >= 18 * 60 ? addDays(c.day, 1) : c.day;
  const plan = dayPlan(tradeDay);
  const t12 = (m) => `${(Math.floor(m / 60) % 12) || 12}${m % 60 ? ":" + String(m % 60).padStart(2, "0") : ""} PM`;
  // When the next session opens: 6 PM New York on the evening before the next day that trades.
  const nextOpen = () => {
    let d = addDays(tradeDay, 1);
    for (let i = 0; i < 14 && dayPlan(d).futures === "closed"; i++) d = addDays(d, 1);
    return nyMoment(addDays(d, -1), 18 * 60, at);
  };
  const why = (p) => (p.name && !p.weekend ? "holiday" : "weekend");
  if (plan.futures === "closed" || (c.mins >= 17 * 60 && c.mins < 18 * 60 && dayPlan(addDays(c.day, 1)).futures === "closed")) {
    // Closed now. If today is a holiday or the session after this one is, say so.
    let reason = c.mins >= 17 * 60 ? why(dayPlan(addDays(c.day, 1))) : why(plan);
    if (cmeClosed(c.day) || cmeClosed(tradeDay)) reason = "holiday";
    const opens = nextOpen();
    return { state: "closed", reason, label: reason === "holiday" ? "Futures closed for the holiday" : "Futures closed for the weekend", until: opens, name: plan.name || dayPlan(c.day).name };
  }
  if (c.mins < 18 * 60 && c.mins >= plan.futuresClose && plan.futures === "short") {
    return { state: "closed", reason: "early", label: `Futures closed early for ${plan.name || "the holiday"}`, until: nextOpen(), name: plan.name };
  }
  if (c.mins >= 17 * 60 && c.mins < 18 * 60) return { state: "break", reason: "break", label: "Futures on their daily break", until: nyMoment(c.day, 18 * 60, at) };
  const closeAt = nyMoment(tradeDay, plan.futuresClose, at);
  if (plan.futures === "short") return { state: "open", reason: "short", label: `Futures open, closing early at ${t12(plan.futuresClose)} NY`, until: closeAt, name: plan.name };
  return { state: "open", reason: "", label: "Futures open", until: closeAt };
}

// The New York stock session: counting down to 9:30, or the time left until 4 PM.
export function nySession(at = new Date()) {
  const c = nyClock(at);
  const tradingDay = (day) => {
    const dow = new Date(day + "T12:00:00Z").getUTCDay();
    return dow > 0 && dow < 6 && !nyseClosed(day);
  };
  const closeMins = dayPlan(c.day).stocksClose;
  if (tradingDay(c.day) && c.mins >= 570 && c.mins < closeMins) {
    const close = nyMoment(c.day, closeMins, at);
    return { open: true, until: close, ms: close - at, early: closeMins < 960 };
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

// The moment a New York time happens on a given New York day, such as 1 PM on Jan 18.
export const nyTime = (day, mins) => nyMoment(day, mins, new Date(day + "T17:00:00Z"));
