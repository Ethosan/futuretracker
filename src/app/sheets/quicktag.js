import { countsAsTrade } from "../../trade.js";
// Quick tag: walk through trades that have no setup, one screen each, a few taps per trade.
import { STRATEGIES, MISTAKES } from "../../constants.js";
import { splitList } from "../../format.js";
import { app, saveTrades } from "../store.js";
import { isGamble } from "../analytics.js";
import { esc, usd, cls, niceDate, openSheet, toast, chips, bindChips, chipValues, seg, bindSeg, segValue } from "../ui.js";
import { EMOTIONS } from "./trade.js";
import { signalsOf, signalsByUse } from "../signals.js";

// Signals only: one trade per screen, tap what triggered it, Next. For trades logged before signals existed.
export function openSignalTag(list) {
  const queue = list.filter(countsAsTrade)
    .filter((t) => !signalsOf(t).length)
    .sort((a, b) => (b.date + (b.entryTime || b.exitTime || "")).localeCompare(a.date + (a.entryTime || a.exitTime || "")));
  if (!queue.length) return toast("Every trade here has a signal");
  const names = signalsByUse(app.settings, app.trades);
  const edits = new Map();
  let i = 0;
  const body = document.createElement("div");
  function draw() {
    const t = queue[i];
    body.innerHTML = `
      <div class="progress"><i style="width:${(((i + 1) / queue.length) * 100).toFixed(1)}%"></i></div>
      <div class="card qt-trade">
        <div class="row between"><div><div class="title">${t.dir === "Short" ? "▼" : "▲"} ${esc(t.instrument || "—")}</div>
          <div class="meta">${niceDate(t.date)} ${esc(t.entryTime || t.exitTime || "")}${splitList(t.strat).length ? " · " + esc(splitList(t.strat).join(", ")) : ""}</div></div>
          <div class="num ${cls(t.netPnl)}" style="font-weight:700;font-size:20px">${usd(t.netPnl)}</div></div>
      </div>
      <div class="group-label">What triggered it</div>
      ${chips("signal", names, edits.get(t.id) || [], { multi: true })}
      <p class="muted small qt-count">${i + 1} of ${queue.length}</p>
      <div class="row" style="gap:10px;margin-top:18px">
        <button type="button" class="btn grow" data-step="-1" ${i === 0 ? "disabled" : ""}>Back</button>
        <button type="button" class="btn grow" data-step="skip">Skip</button>
        <button type="button" class="btn grow primary" data-step="1">${i === queue.length - 1 ? "Finish" : "Next"}</button>
      </div>`;
  }
  const keep = () => {
    const picked = [...new Set(chipValues(body, "signal"))];
    if (picked.length) edits.set(queue[i].id, picked);
    else edits.delete(queue[i].id);
  };
  bindChips(body);
  body.addEventListener("click", (ev) => {
    const step = ev.target.closest("[data-step]")?.dataset.step;
    if (!step) return;
    if (step !== "skip") keep();
    if (step === "-1") i = Math.max(0, i - 1);
    else if (i < queue.length - 1) i++;
    else return sheet.querySelector('[data-x="done"]').click();
    draw();
    body.closest(".sheet-body")?.scrollTo?.(0, 0);
  });
  draw();
  const sheet = openSheet({
    title: "Add signals",
    body,
    doneLabel: "Save",
    onDone: async () => {
      keep();
      if (!edits.size) return;
      const changed = queue.filter((t) => edits.has(t.id)).map((t) => ({ ...t, signals: edits.get(t.id).join(" | ") }));
      await saveTrades(changed);
      toast(changed.length === 1 ? "1 trade tagged" : changed.length + " trades tagged");
    },
  });
}

export function openQuickTag(list) {
  const queue = list.filter(countsAsTrade)
    .filter((t) => !splitList(t.strat).length)
    .sort((a, b) => (b.date + (b.entryTime || b.exitTime || "")).localeCompare(a.date + (a.entryTime || a.exitTime || "")));
  if (!queue.length) return toast("Every trade here has a setup");
  // Setups used before come first, so the likely one is near the top.
  const used = new Map();
  for (const t of app.trades) for (const s of splitList(t.strat)) used.set(s, (used.get(s) || 0) + 1);
  const setups = [...new Set([...[...used].sort((a, b) => b[1] - a[1]).map(([s]) => s), ...STRATEGIES])];
  const emoUse = new Map();
  for (const t of app.trades) for (const e of (t.emo || "").split(" + ")) emoUse.set(e.trim(), (emoUse.get(e.trim()) || 0) + 1);
  const emoTop = [...EMOTIONS].sort((a, b) => (emoUse.get(b) || 0) - (emoUse.get(a) || 0));
  const emosOf = (t) => EMOTIONS.filter((e) => (t.emo || "").toLowerCase().includes(e.toLowerCase()));
  const edits = new Map();
  let i = 0;
  const body = document.createElement("div");

  function draw() {
    const t = queue[i];
    const e = edits.get(t.id) || {};
    body.innerHTML = `
      <div class="progress"><i style="width:${(((i + 1) / queue.length) * 100).toFixed(1)}%"></i></div>
      <div class="card qt-trade">
        <div class="row between"><div><div class="title">${t.dir === "Short" ? "▼" : "▲"} ${esc(t.instrument || "—")}</div>
          <div class="meta">${niceDate(t.date)} ${esc(t.entryTime || t.exitTime || "")}</div></div>
          <div class="num ${cls(t.netPnl)}" style="font-weight:700;font-size:20px">${usd(t.netPnl)}</div></div>
      </div>
      <div class="strip">
        ${seg("adherence", [{ v: "followed", l: "✓ Plan" }, { v: "broke", l: "✗ Broke" }, { v: "gamble", l: "Gamble" }], e.adherence ?? (isGamble(t) ? "gamble" : t.adherence || ""), { optional: true })}
        ${chips("strat", setups.slice(0, 6), e.strat ?? [], { multi: true })}
        ${chips("emo", emoTop.slice(0, 4), e.emo ?? emosOf(t), { multi: true })}
      </div>
      <details class="fold"><summary><span>More</span></summary>
        ${chips("strat", setups.slice(6), e.strat ?? [], { multi: true })}
        <div class="group-label">Mistakes</div>
        ${chips("mistake", MISTAKES.filter((m) => m !== "None"), e.mistake ?? splitList(t.mistake), { multi: true })}
      </details>
      <div class="row" style="gap:10px;margin-top:22px">
        <button type="button" class="btn grow" data-step="-1" ${i === 0 ? "disabled" : ""}>Back</button>
        <button type="button" class="btn grow" data-step="skip">Skip</button>
        <button type="button" class="btn grow primary" data-step="1">${i === queue.length - 1 ? "Finish" : "Next"}</button>
      </div>`;
  }
  function keep() {
    const t = queue[i];
    const strat = [...new Set(chipValues(body, "strat"))];
    const adherence = segValue(body, "adherence") || "";
    const emo = chipValues(body, "emo");
    const mistake = chipValues(body, "mistake");
    if (strat.length || adherence || emo.length || mistake.length) edits.set(t.id, { strat, adherence, emo, mistake });
  }
  bindChips(body);
  bindSeg(body);
  body.addEventListener("click", async (ev) => {
    const step = ev.target.closest("[data-step]")?.dataset.step;
    if (!step) return;
    if (step !== "skip") keep();
    if (step === "-1") i = Math.max(0, i - 1);
    else if (i < queue.length - 1) i++;
    else return sheet.querySelector('[data-x="done"]').click();
    draw();
    body.closest(".sheet-body")?.scrollTo?.(0, 0);
  });
  draw();
  const sheet = openSheet({
    title: "Tag trades",
    body,
    doneLabel: "Save",
    onDone: async () => {
      keep();
      if (!edits.size) return;
      const changed = queue
        .filter((t) => edits.has(t.id))
        .map((t) => {
          const e = edits.get(t.id);
          return {
            ...t,
            strat: e.strat.join(" | "),
            emo: e.emo.length ? e.emo.join(" + ") : t.emo,
            mistake: e.mistake.join(" | "),
            adherence: e.adherence === "gamble" ? "broke" : e.adherence || t.adherence || "",
            gamble: e.adherence === "gamble" ? "1" : e.adherence ? "" : t.gamble,
          };
        });
      await saveTrades(changed);
      toast(changed.length === 1 ? "1 trade tagged" : changed.length + " trades tagged");
    },
  });
}
