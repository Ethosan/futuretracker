// Habit tags the app spotted, waiting for a yes or no. Copies of one trade are reviewed once.
import { app, decideHabits, saveRecords } from "../store.js";
import { esc, niceDate, openSheet, toast, money, cls, icon } from "../ui.js";
import { HABITS, smartConfig } from "../smart.js";

const ideaKey = (t) => [t.date, t.instrument, t.dir, (t.entryTime || t.exitTime || "").slice(0, 5)].join("|");

// Trades with tags still to review, one row per trade idea and tag.
export function pendingHabits() {
  const rows = new Map();
  for (const t of app.enriched) {
    for (const tag of t._habitsPending || []) {
      const k = ideaKey(t) + "|" + tag;
      if (!rows.has(k)) rows.set(k, { k, tag, t, ids: [], pnl: 0 });
      const r = rows.get(k);
      r.ids.push(t.id);
      r.pnl += t.netPnl || 0;
    }
  }
  return [...rows.values()].sort((a, b) => (b.t.date + (b.t.entryTime || b.t.exitTime || "")).localeCompare(a.t.date + (a.t.entryTime || a.t.exitTime || "")));
}

export function openHabitReview() {
  const body = document.createElement("div");
  const draw = () => {
    const rows = pendingHabits();
    body.innerHTML = rows.length
      ? `<p class="hr-lead">Tap ✓ if the tag is right. Tags you approve show up in Insights.</p>
        <div class="list flat">${rows
          .map(
            (r) => `<div class="hr-row" data-k="${esc(r.k)}">
              <div class="grow"><div class="hr-tag"><b>${esc(r.tag)}</b>${r.ids.length > 1 ? `<span class="faint"> · ${r.ids.length} accounts</span>` : ""}</div>
              <div class="hr-sub">${esc(niceDate(r.t.date, { weekday: "short", day: "numeric", month: "short" }))}${r.t.entryTime || r.t.exitTime ? " · " + esc((r.t.entryTime || r.t.exitTime).slice(0, 5)) : ""} · ${esc(r.t.instrument || "")} ${esc(r.t.dir || "")} · <span class="num ${cls(r.pnl)}">${money(r.pnl, { sign: true })}</span></div></div>
              <button type="button" class="icon-btn hr-no" data-no aria-label="Not ${esc(r.tag)}">${icon("close")}</button>
              <button type="button" class="icon-btn hr-yes" data-yes aria-label="Yes, ${esc(r.tag)}">✓</button>
            </div>`,
          )
          .join("")}</div>
        <p class="hr-what">${Object.entries(HABITS).map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join("<br>")}</p>
        <button type="button" class="link hr-auto" data-auto>Tag automatically from now on</button>`
      : `<div class="f-empty">Nothing to review</div>`;
  };
  draw();
  const decide = async (keys, ok) => {
    const rows = pendingHabits().filter((r) => keys.includes(r.k));
    await decideHabits(rows.flatMap((r) => r.ids.map((tradeId) => ({ tradeId, tag: r.tag, ok }))));
  };
  body.addEventListener("click", async (e) => {
    const row = e.target.closest("[data-k]");
    if (row && (e.target.closest("[data-yes]") || e.target.closest("[data-no]"))) {
      await decide([row.dataset.k], !!e.target.closest("[data-yes]"));
      return draw();
    }
    if (e.target.closest("[data-auto]")) {
      await saveRecords([{ ...app.settings, smart: { ...smartConfig(app.settings), reviewHabits: false } }]);
      toast("Habit tags now go on by themselves. You can turn reviewing back on in Settings.");
      sheet.close();
    }
  });
  const sheet = openSheet({
    title: "Review habit tags",
    body,
    doneLabel: "Approve all",
    cancelLabel: "Close",
    onDone: async () => {
      const rows = pendingHabits();
      if (!rows.length) return;
      await decide(rows.map((r) => r.k), true);
      toast(rows.length === 1 ? "1 tag approved" : `${rows.length} tags approved`);
    },
  });
}
