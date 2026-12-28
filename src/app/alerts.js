import {captureNotice} from "./capture-health.js";
import { rankedAccounts } from "./briefing.js";
// Rule alerts: your phone tells you before a rule is broken. Thresholds live in Settings and sync with your journal.
// There's no push server, so alerts come from the app itself: while it's open, or when it wakes with new trades.
import { app } from "./store.js";
import { tradingToday } from "./market.js";
import { ACTIVE, accountMetrics } from "./model.js";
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
    if (reg?.showNotification) return await reg.showNotification(title, { body, tag, icon: "/icon-192.png", badge: "/icon-192.png" });
    new Notification(title, { body, tag, icon: "/icon-192.png" });
  } catch {}
}

const FIRED = "tj2_alerts_fired";
// Sends each alert once a day per account and rule.
export function checkAlerts() {
  if (app.demo || app.loadError || !app.loaded || !notifyAllowed()) return;
  const cfg = alertConfig();
  const today = tradingToday();
  let fired = {};
  try {
    fired = JSON.parse(localStorage.getItem(FIRED) || "{}");
  } catch {}
  if(!fired || typeof fired!=="object" || Array.isArray(fired))fired={};
  for (const k of Object.keys(fired)) if (!k.startsWith(today)) delete fired[k];
  const quiet = inQuietHours(cfg);
  const metrics=[];
  for (const a of app.accounts.filter((x) => ACTIVE.has(x.status))) {
    const m = accountMetrics(a, app.trades, app.txns);
    metrics.push({a,m});
    for (const al of alertsFor(a, m, cfg, today)) {
      if(captureNotice() && ["payout","passed"].includes(al.kind))continue;
      const key = `${today}|${a.id}|${al.kind}${al.breach ? "!" : ""}`;
      if (fired[key] || (quiet && !al.breach)) continue;
      fired[key] = 1;
      if(app.hideMoney)notify("Floe Guard","Check your account in Floe.",key);
      else notify(al.title, al.body, key);
    }
  }
  const issue=today+"|capture";
  if(cfg.quality.on && !quiet && captureNotice() && !fired[issue]){
    fired[issue]=1;
    notify("Floe · Check imports",app.hideMoney?"Review your connection.":captureNotice(),issue);
  }
  const key=today+"|briefing";
  const now=new Date();
  if(cfg.briefing.on && !quiet && !fired[key] && now.toTimeString().slice(0,5)>=cfg.briefing.time){
    const rows=rankedAccounts(metrics,today);
    if(rows.length){
      fired[key]=1;
      const urgent=rows.filter(row=>row.urgent).length;
      notify("Floe · Daily briefing",app.hideMoney?"Your account review is ready.":
        captureNotice() || rows.length+" active · "+urgent+" at risk · "+rows[0].line+". Open Floe for details.",key);
    }
  }
  try {
    localStorage.setItem(FIRED, JSON.stringify(fired));
  } catch {}
}
