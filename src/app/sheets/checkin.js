import { countsAsTrade } from "../../trade.js";
// After-close check-in: did you follow your plan, how it felt, one line to remember. One per trading day, kept on the day's record.
import { app, saveRecords } from "../store.js";
import { esc, money, cls, openSheet, toast } from "../ui.js";
import { isoDate } from "../../format.js";
import { nyClock, isTradingDay, tradingToday } from "../market.js";
import { dayNote, dayId } from "./day.js";

export const PLAN_ANSWERS = [
  { v: "yes", l: "Yes" },
  { v: "partly", l: "Partly" },
  { v: "no", l: "No" },
];
export const MOODS = ["Calm", "Focused", "Rushed", "Bored", "Tilted"];

import { checkinStreak, backDays as back } from "../status.js";

function weekStrip(today) {
  const d = new Date(today + "T12:00:00Z");
  const mon = back(today, (d.getUTCDay() + 6) % 7);
  return ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, i) => {
    const day = back(mon, -i);
    const n = app.days.find((x) => x.date === day);
    const mark = n?.followed === "yes" ? "✓" : n?.followed === "partly" ? "~" : n?.followed === "no" ? "✗" : day > today ? "" : "·";
    return `<span class="wk-d${day === today ? " today" : ""}${n?.followed ? " done f-" + n.followed : ""}"><i>${label}</i><b>${mark}</b></span>`;
  }).join("");
}

export function openCheckin(date = tradingToday()) {
  const d = dayNote(date) || { id: dayId(date), kind: "day", date };
  const trades = app.enriched.filter((t) => t.date === date);
  const count = trades.filter(countsAsTrade).length;
  const net = trades.reduce((s, t) => s + (t.netPnl || 0), 0);
  let answer = d.followed || "";
  let mood = d.mood || "";
  const body = document.createElement("div");
  function draw(saved = false) {
    if (saved) {
      const streak = checkinStreak(app.days, date);
      body.innerHTML = `<div class="ci-done"><b>Check-in saved</b><p>${streak > 1 ? `That's ${streak} trading days in a row.` : "That's your first one in a row."} Your notes show up in Insights next to each day.</p></div>
        <div class="group-label">This week</div><div class="wk-strip">${weekStrip(date)}</div>`;
      return;
    }
    body.innerHTML = `
      <p class="ci-lead">${trades.length ? `The market closed. <b class="num ${cls(net)}">${money(net, { sign: true })}</b> from ${count} ${count === 1 ? "trade" : "trades"}.` : "No trades logged today."}</p>
      <div class="group-label">Did you follow your plan?</div>
      <div class="ci-opts">${PLAN_ANSWERS.map((o) => `<button type="button" class="chip big" data-ans="${o.v}" aria-pressed="${answer === o.v}">${o.l}</button>`).join("")}</div>
      <div class="group-label">How did it feel?</div>
      <div class="chips wrap">${MOODS.map((m) => `<button type="button" class="chip" data-mood="${m}" aria-pressed="${mood === m}">${m}</button>`).join("")}</div>
      <div class="field"><label for="ci-note">One thing to remember</label><input id="ci-note" name="note" maxlength="140" value="${esc(d.oneLine || "")}" placeholder="Optional"></div>
      <button type="button" class="btn primary block ci-save" data-save ${answer ? "" : "disabled"}>${answer ? "Save check-in" : "Answer the plan question to save"}</button>
      <div class="group-label">This week</div><div class="wk-strip">${weekStrip(date)}</div>`;
  }
  draw();
  body.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-ans]")?.dataset.ans;
    if (a) {
      answer = a;
      const note = body.querySelector("[name=note]")?.value;
      draw();
      if (note != null) body.querySelector("[name=note]").value = note;
      return;
    }
    const m = e.target.closest("[data-mood]")?.dataset.mood;
    if (m) {
      mood = mood === m ? "" : m;
      body.querySelectorAll("[data-mood]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mood === mood)));
      return;
    }
    if (e.target.closest("[data-save]") && answer) {
      await saveRecords([{ ...d, followed: answer, mood, oneLine: body.querySelector("[name=note]").value.trim(), checkedAt: new Date().toISOString() }]);
      draw(true);
      toast("Check-in saved");
    }
  });
  return openSheet({ title: "How did today go?", body, cancelLabel: "Close" });
}

// Once a trading day, after New York's 4 PM close, if you traded and haven't checked in yet.
export function maybeCheckin(now = new Date()) {
  const today = isoDate(now);
  const ny = nyClock(now);
  if (!isTradingDay(ny.day) || ny.mins < 960) return false;
  if (!app.enriched.some((t) => t.date === today)) return false;
  if (dayNote(today)?.followed) return false;
  try {
    if (localStorage.getItem("tj2_checkin_asked") === today) return false;
    localStorage.setItem("tj2_checkin_asked", today);
  } catch {}
  openCheckin(today);
  return true;
}
