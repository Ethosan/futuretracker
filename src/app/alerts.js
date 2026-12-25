// Rule alerts: your phone tells you before a rule is broken. Thresholds live in Settings and sync with your journal.
// There's no push server, so alerts come from the app itself: while it's open, or when it wakes with new trades.
import { app } from "./store.js";
import { tradingToday } from "./market.js";
import { ACTIVE, accountMetrics } from "./model.js";
import { isoDate } from "../format.js";
import { ALERT_DEFAULTS, alertsFor, inQuietHours } from "./alert-rules.js";
export { ALERT_DEFAULTS, alertsFor, inQuietHours };

export const alertConfig = (s = app.settings) => {
  const c = s?.alerts || {};
  return Object.fromEntries(Object.entries(ALERT_DEFAULTS).map(([k, v]) => [k, { ...v, ...(c[k] || {}) }]));
};

export const notifySupported = () => typeof window !== "undefined" && "Notification" in window;
export const notifyAllowed = () => notifySupported() && Notification.permission === "granted";

async function notify(title, body, tag) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.showNotification) return reg.showNotification(title, { body, tag, icon: "/icon-192.png", badge: "/icon-192.png" });
    new Notification(title, { body, tag, icon: "/icon-192.png" });
  } catch {}
}

const FIRED = "tj2_alerts_fired";
// Sends each alert once a day per account and rule.
export function checkAlerts() {
  if (app.demo || !app.loaded || !notifyAllowed()) return;
  const cfg = alertConfig();
  const today = tradingToday();
  let fired = {};
  try {
    fired = JSON.parse(localStorage.getItem(FIRED) || "{}");
  } catch {}
  for (const k of Object.keys(fired)) if (!k.startsWith(today)) delete fired[k];
  const quiet = inQuietHours(cfg);
  for (const a of app.accounts.filter((x) => ACTIVE.has(x.status))) {
    const m = accountMetrics(a, app.trades, app.txns);
    for (const al of alertsFor(a, m, cfg)) {
      const key = `${today}|${a.id}|${al.kind}${al.breach ? "!" : ""}`;
      if (fired[key] || (quiet && !al.breach)) continue;
      fired[key] = 1;
      notify(al.title, al.body, key);
    }
  }
  try {
    localStorage.setItem(FIRED, JSON.stringify(fired));
  } catch {}
}
