// Quick tag: walk through trades that have no setup, one screen each, a few taps per trade.
import { STRATEGIES, MISTAKES } from "../../constants.js";
import { splitList } from "../../format.js";
import { app, saveTrades } from "../store.js";
import { accountName } from "../model.js";
import { isGamble } from "../analytics.js";
import { esc, usd, cls, niceDate, openSheet, toast, chips, bindChips, chipValues, seg, bindSeg, segValue } from "../ui.js";
import { EMOTIONS } from "./trade.js";

export function openQuickTag(list) {
  const queue = list
    .filter((t) => !splitList(t.strat).length)
    .sort((a, b) => (b.date + (b.entryTime || b.exitTime || "")).localeCompare(a.date + (a.entryTime || a.exitTime || "")));
  if (!queue.length) return toast("Every trade here has a setup");
  // Setups used before come first, so the likely one is near the top.
  const used = new Map();
  for (const t of app.trades) for (const s of splitList(t.strat)) used.set(s, (used.get(s) || 0) + 1);
  const setups = [...new Set([...[...used].sort((a, b) => b[1] - a[1]).map(([s]) => s), ...STRATEGIES])];
  const edits = new Map();
  let i = 0;
  const body = document.createElement("div");

  function draw() {
    const t = queue[i];
    const e = edits.get(t.id) || {};
    body.innerHTML = `
      <div class="row between small muted" style="margin-bottom:8px"><span>${i + 1} of ${queue.length}</span><span>${edits.size} tagged</span></div>
      <div class="progress"><i style="width:${((i / queue.length) * 100).toFixed(1)}%"></i></div>
      <div class="card qt-trade">
        <div class="row between"><div><div class="title">${esc(t.instrument || "—")} ${t.dir ? `<span class="pill ${t.dir === "Long" ? "long" : "short"}">${esc(t.dir)}</span>` : ""}</div>
          <div class="meta">${niceDate(t.date)} ${esc(t.entryTime || t.exitTime || "")} · ${esc(t._acc ? accountName(t._acc) : t.account || "")}</div></div>
          <div class="num ${cls(t.netPnl)}" style="font-weight:700;font-size:20px">${usd(t.netPnl)}</div></div>
      </div>
      <div class="group-label">Setup</div>
      ${chips("strat", setups, e.strat ?? [], { multi: true })}
      <div class="group-label">Did you follow your plan?</div>
      ${seg("adherence", [{ v: "followed", l: "Followed" }, { v: "broke", l: "Broke it" }, { v: "gamble", l: "Gamble" }], e.adherence ?? (isGamble(t) ? "gamble" : t.adherence || ""), { optional: true })}
      <div class="group-label">How you felt</div>
      ${chips("emo", EMOTIONS, e.emo ?? splitList((t.emo || "").replace(/ \+ /g, " | ")), { multi: true })}
      <div class="group-label">Mistakes</div>
      ${chips("mistake", MISTAKES.filter((m) => m !== "None"), e.mistake ?? splitList(t.mistake), { multi: true })}
      <div class="row" style="gap:10px;margin-top:22px">
        <button type="button" class="btn grow" data-step="-1" ${i === 0 ? "disabled" : ""}>Back</button>
        <button type="button" class="btn grow" data-step="skip">Skip</button>
        <button type="button" class="btn grow primary" data-step="1">${i === queue.length - 1 ? "Finish" : "Next"}</button>
      </div>`;
  }
  function keep() {
    const t = queue[i];
    const strat = chipValues(body, "strat");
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
