// Last week in a few lines, made for you on Monday. Opening it once puts it away for the week.
import { app } from "../store.js";
import { ACTIVE, accountMetrics } from "../model.js";
import { esc, niceDate, openSheet, money, cls } from "../ui.js";
import { weekRecap } from "../smart.js";
import { shortName, accountTag } from "../status.js";

const SEEN = "tj2_recap_seen";
export const recapSeen = (weekStart) => {
  try {
    return localStorage.getItem(SEEN) === weekStart;
  } catch {
    return false;
  }
};

// The active account with the least drawdown room left, as a share of its drawdown.
function closestRule() {
  let worst = null;
  for (const a of app.accounts.filter((x) => ACTIVE.has(x.status) && x.status !== "pending")) {
    const m = accountMetrics(a, app.trades, app.txns);
    if (m.roomPct == null || !(m.tradingDays || m.trades)) continue;
    if (!worst || m.roomPct < worst.m.roomPct) worst = { a, m };
  }
  return worst && worst.m.roomPct < 0.6 ? { name: [shortName(worst.a), accountTag(worst.a)].filter(Boolean).join(" "), room: Math.max(0, worst.m.room) } : null;
}

export const recapFor = (weekStart) => weekRecap(app.enriched, weekStart, closestRule());

export function openRecap(weekStart, after) {
  const r = recapFor(weekStart);
  if (!r) return;
  if (!app.demo) try {
    localStorage.setItem(SEEN, weekStart);
  } catch {}
  const lines = [
    ["Total", `<span class="num ${cls(r.net)}">${money(r.net, { sign: true })}</span>`],
    ["Traded", `${r.trades} ${r.trades === 1 ? "trade" : "trades"} over ${r.days} ${r.days === 1 ? "day" : "days"}`],
    r.best && ["Best setup", `${esc(r.best.name)} <span class="num pos">${money(r.best.net, { sign: true })}</span>`],
    r.worst && ["Worst setup", `${esc(r.worst.name)} <span class="num neg">${money(r.worst.net, { sign: true })}</span>`],
    r.closest && ["Closest to a rule", `${esc(r.closest.name)}, ${money(r.closest.room)} drawdown room`],
  ].filter(Boolean);
  openSheet({
    title: `Week of ${niceDate(r.from, { day: "numeric", month: "short" })}`,
    body: `<dl class="rd recap">${lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>
      <div class="t-act"><a class="btn" href="#insights/weekly" data-x="cancel">Weekly review</a></div>`,
    cancelLabel: "Close",
    onClose: after,
  });
}
