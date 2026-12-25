// Market clock: is CME futures trading open, and how long until New York's 9:30 open or its close.
// Full-day closures only; early closes on half days are not modelled.

const CME_CLOSED = new Set(["2026-01-01", "2026-04-03", "2026-12-25", "2027-01-01", "2027-03-26", "2027-12-24"]);
const NYSE_CLOSED = new Set([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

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

const addDays = (day, n) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Futures: Sunday 6 PM to Friday 5 PM New York time, with a break from 5 to 6 PM each weekday.
export function futuresStatus(at = new Date()) {
  const c = nyClock(at);
  if (CME_CLOSED.has(c.day)) return { state: "closed", label: "Futures closed for the holiday" };
  if (c.dow === 6 || (c.dow === 0 && c.mins < 18 * 60) || (c.dow === 5 && c.mins >= 17 * 60)) return { state: "closed", label: "Futures closed for the weekend" };
  if (c.mins >= 17 * 60 && c.mins < 18 * 60) return { state: "break", label: "Futures on their daily break" };
  return { state: "open", label: "Futures open" };
}

// The New York stock session: counting down to 9:30, or the time left until 4 PM.
export function nySession(at = new Date()) {
  const c = nyClock(at);
  const tradingDay = (day) => {
    const dow = new Date(day + "T12:00:00Z").getUTCDay();
    return dow > 0 && dow < 6 && !NYSE_CLOSED.has(day);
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
  return dow > 0 && dow < 6 && !NYSE_CLOSED.has(day);
}

// The trading day that is n trading days after a day (n = 0 is the next one on or after it).
export function addTradingDays(day, n) {
  let d = day;
  while (!isTradingDay(d)) d = addDays(d, 1);
  for (let i = 0; i < n; i++) do d = addDays(d, 1); while (!isTradingDay(d));
  return d;
}
