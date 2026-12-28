import { countsAsTrade } from "../trade.js";
// Home screen widgets. The Floe Android app opens this site in Chrome and keeps three widgets on the home
// screen. While the site is open, it sends the app a small summary over a message port: today's P&L, the
// tightest daily loss room, the accounts worst news first, the next payout and the New York clock. Nothing
// leaves the phone. Only the app can open the port: Chrome checks the app's signing key against
// /.well-known/assetlinks.json before it lets the app talk to the page.
import { ACTIVE, accountMetrics, payoutProgress } from "./model.js";
import { accountState, accountTag, payoutPlan, shortName } from "./status.js";
import { markFor, COLORS } from "./marks.js";
import { nySession, tradingToday, getDayMode, nyTime } from "./market.js";
import { money } from "./ui.js";

const HELLO = "floe-widgets";
const ORDER = { care: 0, payout: 1, ok: 2 };

// When "today" ends: 6 PM New York for the futures session day, else midnight on this phone.
function dayEnds(day, now) {
  if (getDayMode() === "device") {
    const d = new Date(now);
    d.setHours(24, 0, 0, 0);
    return d.getTime();
  }
  return nyTime(day, 18 * 60).getTime();
}

const clamp = (v) => (v == null || !isFinite(v) ? null : Math.max(0, Math.min(1, v)));

// The summary the widgets draw. Numbers come with the words already written, so the app stays simple.
export function widgetSnapshot(data, now = new Date(), thisYear = new Date().getFullYear()) {
  const { accounts = [], trades = [], enriched = [], txns = [], logos = [] } = data;
  const day = tradingToday(now);
  const todays = enriched.filter((t) => t.date === day);
  const count = todays.filter(countsAsTrade).length;
  const pnl = todays.reduce((s, t) => s + (t.netPnl || 0), 0);
  const traded = new Set(todays.map((t) => t.account).filter(Boolean));

  const rows = accounts
    .filter((a) => ACTIVE.has(a.status))
    .map((a) => {
      const m = accountMetrics(a, trades, txns, day);
      return { a, m, s: accountState(a, m), p: payoutPlan(a, m, day, thisYear) };
    });
  rows.sort((x, y) => ORDER[x.s.group] - ORDER[y.s.group] || (x.m.roomPct ?? 1) - (y.m.roomPct ?? 1));

  // The account with the least daily loss room left, among those with a daily limit.
  const dll = rows.filter((r) => r.m.dll && r.a.status !== "pending").sort((x, y) => x.m.dllRoom - y.m.dllRoom)[0];

  const ready = rows.filter((r) => r.p.ready).sort((x, y) => (y.p.amount || 0) - (x.p.amount || 0));
  const coming = rows.filter((r) => !r.p.ready && r.m.phase === "funded" && r.p.date).sort((x, y) => x.p.date.localeCompare(y.p.date));
  const next = ready[0] || coming[0];
  const after = (ready[0] ? ready[1] || coming[0] : coming[1]) || null;

  const ny = nySession(now);
  const name = (a) => shortName(a);
  const tag = (a) => accountTag(a).replace("#", "");

  return {
    v: 1,
    at: now.getTime(),
    day,
    dayEnds: dayEnds(day, now),
    today: {
      pnl: Math.round(pnl),
      text: money(pnl, { sign: true }),
      sub: todays.length ? `${count} ${count === 1 ? "trade" : "trades"} · ${traded.size} ${traded.size === 1 ? "account" : "accounts"}` : "No trades yet",
    },
    loss: dll
      ? { name: name(dll.a), room: Math.round(dll.m.dllRoom), limit: dll.m.dll, text: money(Math.max(0, dll.m.dllRoom)), sub: `${name(dll.a)} · ${money(dll.m.dll)} daily limit`, pct: clamp(dll.m.dllRoom / dll.m.dll) }
      : null,
    counts: {
      active: rows.length,
      care: rows.filter((r) => r.s.group === "care").length,
      payout: rows.filter((r) => r.s.group === "payout").length,
    },
    accounts: rows.slice(0, 4).map(({ a, m, s }) => {
      const mk = markFor(a, logos);
      const funded = m.phase === "funded";
      const mid = funded ? (!m.rules?.reviewPayout && m.rules?.minPayout ? Math.max(0, m.cyclePnl) / (m.guard?.target || Number(m.rules.minPayout)) : null) : m.target ? m.targetPct : null;
      return {
        id: a.id,
        name: name(a),
        tag: tag(a),
        glyph: mk.glyph,
        color: COLORS[mk.color] || COLORS.slate,
        line: s.group === "payout" && funded ? `Payout ready · ${money(payoutPlan(a, m, day, thisYear).amount || 0)}` : s.line,
        tone: s.group === "care" ? "risk" : s.group === "payout" || s.tone === "pos" ? "pos" : "",
        room: clamp(m.roomPct),
        mid: clamp(mid),
        pay: funded ? clamp(payoutProgress(m)) : null,
      };
    }),
    payout: next
      ? {
          name: name(next.a),
          ready: !!next.p.ready,
          amount: next.p.amount != null ? Math.round(next.p.amount) : null,
          text: next.p.amount != null ? money(next.p.amount) : "",
          when: next.p.ready ? "ready now" : next.p.when,
          pct: next.p.ready ? 1 : clamp(payoutProgress(next.m)) ?? 0,
          then: after ? `Then ${name(after.a)} ${after.p.ready ? "is ready too" : "· " + after.p.when}` : "",
        }
      : null,
    ny: { open: ny.open, at: ny.until.getTime() },
  };
}

// The page side of the link. The app opens it once the page has loaded and sends "floe-widgets"; the page keeps
// the port and sends a fresh summary after every change.
// Only the app may open it. Chrome delivers the app's message with no source window and with this site's own
// origin (the origin Chrome checked against assetlinks.json). Any page or window that posts to this one
// (window.open, a popup) shows up with its window as e.source, so it is turned away even without the
// Cross-Origin-Opener-Policy header.
let port = null;
export const fromApp = (e, origin = location.origin) =>
  e?.data === HELLO && e.source === null && e.origin === origin && e.ports?.length === 1;

export function startWidgetLink(getData, onChange) {
  addEventListener("message", (e) => {
    if (!fromApp(e)) return;
    port = e.ports[0];
    port.onmessage = () => send(getData);
    send(getData);
  });
  onChange(() => send(getData));
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && send(getData));
}

function send(getData) {
  if (!port) return;
  try {
    const d = getData();
    if (!d.loaded) return;
    port.postMessage(JSON.stringify(widgetSnapshot(d)));
  } catch (err) {
    console.warn("Widget summary not sent", err);
  }
}
