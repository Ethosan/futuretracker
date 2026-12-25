// Pick the icon for one account or for every account at its firm: a colour and an icon, or your own logo picture.
import { app, saveRecords, removeRecord } from "../store.js";
import { openSheet, esc, toast } from "../ui.js";
import { GLYPHS, COLORS, firmKey, firmMark, firmDesigns, markFor, markTile, logoId, shrinkImage, safeImage, LOGO_TYPES, LOGO_HINT } from "../marks.js";
import { firmOf } from "../status.js";

export function openMarkSheet(a, opts = {}) {
  const fk = firmKey(a);
  const firmName = firmOf(a);
  const personal = a.firm === "personal" || a.firm === "paper";
  const recOf = (scope) => app.logos.find((r) => r.id === logoId(scope, scope === "acc" ? a.id : fk));
  let scope = opts.scope === "firm" ? "firm" : recOf("acc") || personal ? "acc" : "firm";
  // Working copy per scope; saved only on Save.
  const draft = {
    acc: { ...(recOf("acc") || {}) },
    firm: { ...(recOf("firm") || {}) },
  };
  const body = document.createElement("div");
  body.className = "mark-sheet";

  const preview = () => {
    if (scope === "firm") {
      const base = firmMark(fk, []);
      return { image: safeImage(draft.firm.image), glyph: draft.firm.glyph || base.glyph, color: draft.firm.color || base.color, style: draft.firm.style || base.style };
    }
    const d = draft.acc;
    const logos = app.logos.filter((r) => r.id !== logoId("acc", a.id) && r.id !== logoId("firm", fk));
    const firmRec = { id: logoId("firm", fk), ...draft.firm };
    const accRec = d.image || d.glyph || d.color || d.style ? [{ id: logoId("acc", a.id), ...d }] : [];
    return markFor({ ...a, mark: null }, [...logos, firmRec, ...accRec]);
  };

  function render() {
    const m = preview();
    const d = draft[scope];
    body.innerHTML = `
      <div class="mk-preview">${markTile(m, 72)}<div class="mk-names"><b class="ellipsis">${esc(scope === "firm" ? `All ${firmName} accounts` : a.nickname || a.label || firmName)}</b><span class="muted small">${m.image ? "Your logo" : "Icon and colour"}</span></div></div>
      ${personal ? "" : `<div class="seg mk-scope"><button type="button" data-scope="firm" aria-pressed="${scope === "firm"}">Every ${esc(firmName)} account</button><button type="button" data-scope="acc" aria-pressed="${scope === "acc"}">Only this one</button></div>`}
      <div class="group-label">Designs</div>
      <div class="mk-designs">${firmDesigns(fk)
        .map((x, i) => `<button type="button" class="mk-design" data-design="${i}" aria-label="Design ${i + 1}" aria-pressed="${!m.image && m.glyph === x.glyph && m.color === x.color && (m.style || "solid") === x.style}">${markTile(x, 48)}</button>`)
        .join("")}</div>
      <div class="group-label">Colour</div>
      <div class="mk-colors">${Object.entries(COLORS)
        .map(([k, v]) => `<button type="button" class="mk-color" style="--mk:${v}" data-color="${k}" aria-label="${k}" aria-pressed="${!m.image && m.color === k}"></button>`)
        .join("")}</div>
      <div class="group-label">Icon</div>
      <div class="mk-glyphs">${Object.keys(GLYPHS)
        .map((g) => `<button type="button" class="mk-glyph" data-glyph="${g}" aria-label="${g}" aria-pressed="${!m.image && m.glyph === g}">${markTile({ glyph: g, color: m.color, style: m.style }, 34)}</button>`)
        .join("")}</div>
      <div class="group-label">Logo</div>
      <div class="form-group"><label class="field mk-upload"><span class="grow">${d.image ? "Change picture" : `Use a picture${scope === "firm" ? ` of the ${esc(firmName)} logo` : ""}`}</span><input type="file" accept="${LOGO_TYPES}" data-file hidden></label></div>
      <p class="form-note">${LOGO_HINT} It's shrunk on your phone and saved with your accounts.</p>
      ${d.image || d.glyph || d.color || d.style ? `<button type="button" class="link mk-reset" data-reset>${scope === "firm" ? "Back to the built-in look" : `Same as the other ${esc(firmName)} accounts`}</button>` : ""}`;
  }
  render();

  body.addEventListener("click", (e) => {
    const s = e.target.closest("[data-scope]")?.dataset.scope;
    if (s) return (scope = s), render();
    const di = e.target.closest("[data-design]")?.dataset.design;
    if (di != null) return (draft[scope] = { ...draft[scope], ...firmDesigns(fk)[Number(di)], image: "" }), render();
    const c = e.target.closest("[data-color]")?.dataset.color;
    if (c) return (draft[scope] = { ...draft[scope], color: c, image: "" }), render();
    const g = e.target.closest("[data-glyph]")?.dataset.glyph;
    if (g) return (draft[scope] = { ...draft[scope], glyph: g, image: "" }), render();
    if (e.target.closest("[data-reset]")) return (draft[scope] = {}), render();
  });
  body.addEventListener("change", async (e) => {
    if (!e.target.matches("[data-file]")) return;
    try {
      const image = await shrinkImage(e.target.files[0]);
      draft[scope] = { ...draft[scope], image };
      render();
    } catch (err) {
      toast(err.message, true);
    }
  });

  openSheet({
    title: "Icon",
    body,
    onDone: async () => {
      const ops = [];
      for (const sc of ["firm", "acc"]) {
        const d = draft[sc];
        const prev = recOf(sc);
        const empty = !d.image && !d.glyph && !d.color && !d.style;
        if (empty && prev) await removeRecord(prev);
        else if (!empty) {
          const key = sc === "acc" ? a.id : fk;
          ops.push({ ...(prev || {}), id: logoId(sc, key), kind: "logo", scope: sc, key, image: safeImage(d.image), glyph: d.glyph || "", color: d.color || "", style: d.style || "" });
        }
      }
      if (ops.length) await saveRecords(ops);
      toast("Icon saved");
    },
  });
}
