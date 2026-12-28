import { countsAsTrade } from "../../trade.js";
// A note for one day: the plan before the session, how it went, a grade, or that you sat it out.
import { app, saveRecords } from "../store.js";
import { esc, niceDate, openSheet, toast, seg, bindSeg, segValue, money, cls } from "../ui.js";

export const dayId = (date) => "day_" + date;
export const dayNote = (date) => app.days.find((d) => d.date === date) || null;
export const hasNote = (d) => !!(d && (d.plan || d.review || d.grade || d.satOut));

export function openDaySheet(date) {
  const d = dayNote(date) || { id: dayId(date), kind: "day", date };
  const trades = app.enriched.filter((t) => t.date === date);
  const count = trades.filter(countsAsTrade).length;
  const net = trades.reduce((s, t) => s + (t.netPnl || 0), 0);
  const body = document.createElement("form");
  body.innerHTML = `
    <div class="day-sum">${trades.length ? `${count} ${count === 1 ? "trade" : "trades"} <b class="num ${cls(net)}">${money(net, { sign: true })}</b>` : "No trades this day"}</div>
    <div class="group-label">Grade the day</div>
    ${seg("grade", ["A", "B", "C", "D"].map((g) => ({ v: g, l: g })), d.grade || "", { optional: true })}
    <label class="toggle-row"><input type="checkbox" name="satOut" ${d.satOut ? "checked" : ""}><span>I sat out today on purpose</span></label>
    <div class="field"><label for="dn-plan">Plan</label><textarea id="dn-plan" name="plan" rows="3" placeholder="Levels, bias, max loss for the day">${esc(d.plan || "")}</textarea></div>
    <div class="field"><label for="dn-review">How it went</label><textarea id="dn-review" name="review" rows="4" placeholder="What worked, what to change">${esc(d.review || "")}</textarea></div>`;
  bindSeg(body);
  openSheet({
    title: niceDate(date, { weekday: "long", day: "numeric", month: "long" }),
    body,
    onDone: async () => {
      const f = body.elements;
      const rec = { ...d, plan: f.plan.value.trim(), review: f.review.value.trim(), grade: segValue(body, "grade") || "", satOut: f.satOut.checked };
      if (!hasNote(rec) && !hasNote(d)) return;
      await saveRecords([rec]);
      toast("Day note saved");
    },
  });
}
