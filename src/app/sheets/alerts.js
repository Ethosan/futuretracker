// Alerts settings: a lock-screen preview, each rule with a switch and a stepper, and quiet hours.
import { app, saveRecords } from "../store.js";
import { esc, money, openSheet, toast } from "../ui.js";
import { alertConfig, notifySupported, notifyAllowed, checkAlerts } from "../alerts.js";

const RULES = [
  { k: "dll", label: "Near the daily loss limit", sub: (c) => `When ${money(c.amount)} or less is left today`, field: "amount", step: 50, min: 50, max: 2000, show: (v) => money(v) },
  { k: "room", label: "Drawdown room low", sub: (c) => `When ${c.pct}% or less of the drawdown is left`, field: "pct", step: 5, min: 5, max: 80, show: (v) => v + "%" },
  { k: "consistency", label: "Consistency rule", sub: (c) => `When your best day passes ${c.pct}% of profit before a payout, or today reaches 90% of the threshold for a higher target`, field: "pct", step: 5, min: 10, max: 90, show: (v) => v + "%" },
  { k: "briefing", label: "Daily briefing", sub: () => "Once per trading day after your chosen local time" },
  { k: "quality", label: "Incomplete records", sub: () => "Missing P&L, uncertain holding times or a payout cutoff to verify" },
  { k: "payout", label: "Payout checks met", sub: () => "When journal checks pass. Confirm with the firm." },
  { k: "passed", label: "Evaluation passed", sub: () => "When an evaluation reaches its target with the minimum days" },
];
const time12 = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`;
};

export function openAlertsSheet() {
  const cfg = alertConfig();
  const body = document.createElement("div");
  function preview() {
    const r = cfg.dll.on ? ["Tradeify 50K: " + money(cfg.dll.amount) + " left today", "You're close to the daily loss limit."] : cfg.room.on ? [`Lucid 50K: ${cfg.room.pct}% drawdown room left`, "Trade smaller or stop for today."] : ["Pace 50K · Payout checks met", "Confirm eligibility with your firm."];
    return `<div class="lock"><div class="lock-app"><i></i>Floe<span>now</span></div><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div><p class="lock-cap">How an alert looks on your lock screen</p>`;
  }
  function draw() {
    const perm = !notifySupported() ? "unsupported" : notifyAllowed() ? "on" : Notification.permission === "denied" ? "denied" : "ask";
    body.innerHTML = `
      <div data-preview>${preview()}</div>
      ${perm === "ask" ? `<button type="button" class="btn primary block" data-allow style="margin-top:12px">Turn on notifications</button>` : perm === "denied" ? `<p class="plan-note">Notifications are blocked for this site. Allow them in your browser's site settings.</p>` : perm === "unsupported" ? `<p class="plan-note">This browser can't show notifications. On iPhone, add the app to your home screen first.</p>` : ""}
      <div class="list" style="margin-top:14px">${RULES.map((r) => {
        const c = cfg[r.k];
        return `<div class="item al-row" data-rule="${r.k}"><div class="grow"><div class="title">${esc(r.label)}</div><div class="meta">${esc(r.sub(c))}</div>
          ${r.k==="briefing" && c.on?`<input type="time" data-brief-time aria-label="Daily briefing time" value="${esc(c.time)}">`:""}
          ${r.field && c.on ? `<div class="stepper al-step"><span class="small muted">Warn me at</span><button type="button" data-step="-1" aria-label="Less">−</button><b class="num">${esc(r.show(c[r.field]))}</b><button type="button" data-step="1" aria-label="More">+</button></div>` : ""}</div>
          <input type="checkbox" class="toggle" data-on="${r.k}" aria-label="${esc(r.label)}" ${c.on ? "checked" : ""}></div>`;
      }).join("")}
        <div class="item al-row"><div class="grow"><div class="title">Quiet hours</div><div class="meta">${cfg.quiet.on ? `No alerts from ${time12(cfg.quiet.from)} to ${time12(cfg.quiet.to)}, except rule breaks` : "Alerts can come at any time"}</div>
          ${cfg.quiet.on ? `<div class="row" style="gap:8px;margin-top:8px"><input type="time" data-q="from" value="${esc(cfg.quiet.from)}" aria-label="Quiet from"><span class="muted">to</span><input type="time" data-q="to" value="${esc(cfg.quiet.to)}" aria-label="Quiet until"></div>` : ""}</div>
          <input type="checkbox" class="toggle" data-on="quiet" aria-label="Quiet hours" ${cfg.quiet.on ? "checked" : ""}></div>
      </div>
      <p class="plan-note">Floe checks while open and when you return. A closed browser cannot send these alerts.</p>`;
  }
  draw();
  body.addEventListener("click", async (e) => {
    if (e.target.closest("[data-allow]")) {
      const p = await Notification.requestPermission();
      if (p === "granted") toast("Notifications on");
      return draw();
    }
    const st = e.target.closest("[data-step]");
    if (st) {
      const r = RULES.find((x) => x.k === st.closest("[data-rule]").dataset.rule);
      const c = cfg[r.k];
      c[r.field] = Math.max(r.min, Math.min(r.max, c[r.field] + Number(st.dataset.step) * r.step));
      draw();
    }
  });
  body.addEventListener("change", (e) => {
    const on = e.target.dataset.on;
    if (on) cfg[on].on = e.target.checked;
    if(e.target.matches("[data-brief-time]") && e.target.value)cfg.briefing.time=e.target.value;
    const q = e.target.dataset.q;
    if (q) cfg.quiet[q] = e.target.value;
    draw();
  });
  openSheet({
    title: "Alerts",
    body,
    onDone: async () => {
      await saveRecords([{ ...app.settings, alerts: cfg }]);
      toast("Alerts saved");
      checkAlerts();
    },
  });
}
