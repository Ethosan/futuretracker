// Log Trade screen: the trade form, entry and exit legs, live P&L, screenshots and saving.
import { MISTAKES, OUTCOMES, STRATEGIES } from "../constants.js";
import { esc, isoDate, splitList } from "../format.js";
import { cleanImageBlob } from "../image-bytes.js";
import {
  imageDb,
  imageHost,
  imageLabel,
  showImage,
  uploadImage,
} from "../screenshots.js";
import { getStore, state, storageMode, tradeById } from "../state.js";
import {
  computeTrade,
  entryDefaults,
  normalizeTrade,
  outcomeOf,
  packLegs,
  validateTrade,
} from "../trade.js";
import {
  $,
  pressedValues,
  setPressed,
  setSync,
  toast,
  withSpinner,
} from "../ui.js";

let onSaved = () => {};

export const syncedLabel = () =>
  ({
    demo: "Demo data, not saved",
    local: "Saved on this device",
  })[storageMode()] || "Synced";

const FORM_FIELDS = {
  date: "f-date",
  entryTime: "f-entryTime",
  instrument: "f-instrument",
  account: "f-account",
  dir: "f-dir",
  session: "f-session",
  marketCondition: "f-condition",
  contracts: "f-contracts",
  stop: "f-stop",
  target: "f-target",
  catalyst: "f-catalyst",
  thesis: "f-thesis",
  emo: "f-emo",
  exitTime: "f-exitTime",
  managedStop: "f-managedStop",
  commission: "f-commission",
  post: "f-post",
  right: "f-right",
  lesson: "f-lesson",
  chart: "f-chart",
};

const CALC_FIELDS = [
  "f-rr",
  "f-ticksRisk",
  "f-maxRisk",
  "f-grossPnl",
  "f-netPnl",
  "f-r",
];

function legRow(kind, price = "", contracts = "") {
  const row = document.createElement("div");
  row.className = "leg-row";
  row.innerHTML = `
    <input class="leg-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Price" aria-label="${kind} price" value="${esc(price)}">
    <span class="leg-x" aria-hidden="true">×</span>
    <input class="leg-contracts" type="number" min="1" step="1" inputmode="numeric" placeholder="Lots" aria-label="${kind} contracts" value="${esc(contracts)}">
    <button type="button" class="leg-del" data-action="del-leg" aria-label="Remove ${kind} leg">✕</button>`;
  return row;
}

function addLeg(kind, price, contracts, focus = true) {
  const row = legRow(kind, price, contracts);
  $(kind + "-legs").appendChild(row);
  recalc();
  if (focus) {
    row.querySelector(".leg-price").focus();
  }
}

let recent = null;
let draft = false;
let preferredAccount = null;

export function prepareEntry(date) {
  if (state.editingId || draft) return false;
  const {account, instrument, contracts} = entryDefaults(state.account, recent, state.trades);
  if (date) $("f-date").value = date;
  if (account !== preferredAccount) {
    preferredAccount = account;
    $("f-account").value = account;
    $("f-instrument").value = instrument;
    $("f-contracts").value = contracts;
  }
  return true;
}

function readLegs(kind) {
  const rows = [...$(kind + "-legs").children];
  return rows
    .map((row) => ({
      price: parseFloat(row.querySelector(".leg-price").value),
      contracts:
        rows.length === 1
          ? Number($("f-contracts").value)
          : Number(row.querySelector(".leg-contracts").value),
    }))
    .filter((leg) => leg.price > 0 && leg.contracts > 0);
}

function showLegTotals(kind, legs) {
  const el = $(kind + "-agg");
  if (legs.length <= 1) {
    el.hidden = true;
    return;
  }
  const total = legs.reduce((sum, leg) => sum + leg.contracts, 0),
    avg = legs.reduce((sum, leg) => sum + leg.price * leg.contracts, 0) / total;
  el.hidden = false;
  el.innerHTML = `Avg ${kind}: <b>${avg.toFixed(2)}</b> · Total: <b>${total} contract${total !== 1 ? "s" : ""}</b>`;
}

let lastCalc = null;

function setCalcField(id, value, tone) {
  const el = $(id);
  el.value = value;
  el.classList.toggle("pos", tone === "pos");
  el.classList.toggle("neg", tone === "neg");
}

function recalc() {
  const entryLegs = readLegs("entry");
  const split = $("entry-legs").childElementCount > 1;
  $("f-contracts").readOnly = split;
  if (split)
    $("f-contracts").value = entryLegs.reduce(
      (sum, leg) => sum + leg.contracts,
      0,
    );
  const exitLegs = readLegs("exit");
  setPressed($("side"), $("f-dir").value);
  showLegTotals("entry", entryLegs);
  showLegTotals("exit", exitLegs);
  const calc = computeTrade({
    entryLegs,
    exitLegs,
    contracts: $("f-contracts").value,
    stop: parseFloat($("f-stop").value),
    target: parseFloat($("f-target").value),
    instrument: $("f-instrument").value,
    dir: $("f-dir").value,
    commission: $("f-commission").value,
  });
  const reported =
    state.editingId?.startsWith("closed-") && tradeById(state.editingId);
  if (reported && !reported.entry && !entryLegs.length && !exitLegs.length) {
    calc.net = reported.netPnl;
  }
  lastCalc = calc;
  if (!reported && (!$("f-instrument").value || !$("f-dir").value)) {
    calc.gross = calc.net = calc.r = null;
    if (!$("f-instrument").value) calc.maxRisk = null;
  }
  setCalcField(
    "f-ticksRisk",
    calc.ticks != null ? calc.ticks.toFixed(2) + " pts" : "",
  );
  setCalcField(
    "f-maxRisk",
    calc.maxRisk != null ? "$" + calc.maxRisk.toFixed(2) : "",
  );
  setCalcField("f-rr", calc.rr != null ? "1 : " + calc.rr.toFixed(2) : "");
  const tone = (value) => (value == null ? null : value >= 0 ? "pos" : "neg");
  setCalcField(
    "f-grossPnl",
    calc.gross != null ? calc.gross.toFixed(2) : "",
    tone(calc.gross),
  );
  setCalcField(
    "f-netPnl",
    calc.net != null ? calc.net.toFixed(2) : "",
    tone(calc.net),
  );
  setCalcField(
    "f-r",
    calc.r != null ? (calc.r >= 0 ? "+" : "") + calc.r.toFixed(2) + "R" : "",
    tone(calc.r),
  );
  if (calc.net != null && !pressedValues($("outcome-btns")).length) {
    $("outcome-btns").dataset.suggest =
      calc.net > 0 ? "W" : calc.net < 0 ? "L" : "BE";
  } else {
    delete $("outcome-btns").dataset.suggest;
  }
}

function renderTags(group, values) {
  group.innerHTML = values
    .map(
      (value) =>
        `<button type="button" class="tag" data-value="${esc(value)}" aria-pressed="false">${esc(value)}</button>`,
    )
    .join("");
}

function readForm(id) {
  const trade = {
    id,
    // Preserve legacy spreadsheet values when editing other fields.
    ct: tradeById(id)?.ct || "",
  };
  for (const [key, fieldId] of Object.entries(FORM_FIELDS)) {
    trade[key] = $(fieldId).value;
  }
  if (!trade.date) {
    trade.date = isoDate();
  }
  const strats = pressedValues($("strat-tags")),
    custom = $("f-strat-custom").value.trim();
  if (custom) {
    strats.push(custom);
  }
  trade.strat = strats.join(" | ");
  trade.conf = pressedValues($("conf-btns"))[0] || "";
  trade.outcome =
    pressedValues($("outcome-btns"))[0] ||
    (lastCalc?.net != null ? outcomeOf(lastCalc.net) : "");
  trade.mistake = pressedValues($("mistake-tags"))[0] || "";
  trade.entry = lastCalc?.entry ? lastCalc.entry.toFixed(2) : "";
  trade.exit = lastCalc?.exit ? lastCalc.exit.toFixed(2) : "";
  trade.contracts = $("f-contracts").value;
  trade.rr = $("f-rr").value;
  trade.ticksRisk = $("f-ticksRisk").value;
  trade.grossPnl = $("f-grossPnl").value;
  trade.netPnl = $("f-netPnl").value;
  trade.notes = packLegs(
    $("f-notes").value,
    readLegs("entry"),
    readLegs("exit"),
  );
  return trade;
}

const inputOf = (el) =>
  el.id === "f-dir"
    ? $("side").querySelector("button")
    : el.matches("input, select")
      ? el
      : el.querySelector("input");

function showErrors(errors) {
  document
    .querySelectorAll("#trade-form [aria-invalid]")
    .forEach((el) => el.removeAttribute("aria-invalid"));
  const box = $("form-errors");
  box.hidden = !errors.length;
  box.innerHTML = errors.map((err) => `<li>${esc(err.message)}</li>`).join("");
  for (const err of errors) {
    inputOf($(err.field))?.setAttribute("aria-invalid", "true");
  }
  if (errors.length) {
    inputOf($(errors[0].field))?.focus();
  }
}

async function saveTrade() {
  if ($("save-btn").disabled) return;
  recalc();
  const original =
    state.editingId?.startsWith("closed-") && tradeById(state.editingId);
  const summary =
    original &&
    !original.entry &&
    !readLegs("entry").length &&
    !readLegs("exit").length;
  const errors = validateTrade({
    instrument: $("f-instrument").value,
    dir: $("f-dir").value,
    entryLegs: readLegs("entry"),
    exitLegs: readLegs("exit"),
    stop: parseFloat($("f-stop").value),
    target: parseFloat($("f-target").value),
  }).filter(
    (error) => !summary || !["entry-legs", "exit-legs"].includes(error.field),
  );
  if (
    !summary &&
    (!Number.isSafeInteger(+$("f-contracts").value) ||
      +$("f-contracts").value < 1)
  )
    errors.unshift({
      field: "f-contracts",
      message: "Enter a whole contract quantity.",
    });
  for (const kind of ["entry", "exit"]) {
    const rows = [...$(kind + "-legs").children];
    if (
      rows.length > 1 &&
      rows.some((row) => {
        const qty = +row.querySelector(".leg-contracts").value;
        return (
          !(+row.querySelector(".leg-price").value > 0) ||
          !Number.isSafeInteger(qty) ||
          qty < 1
        );
      })
    )
      errors.push({
        field: kind + "-legs",
        message: "Complete each " + kind + " price and quantity.",
      });
  }
  if (+$("f-commission").value < 0)
    errors.push({ field: "f-commission", message: "Fees cannot be negative." });
  showErrors(errors);
  if (errors.length) {
    return;
  }
  const editingId = state.editingId,
    trade = readForm(editingId || Date.now().toString());
  if (summary) {
    trade.netPnl = original.netPnl;
    trade.contracts = original.contracts;
    trade.outcome = original.outcome;
  }
  setSync("loading", editingId ? "Updating..." : "Saving...");
  try {
    const queued =
        (
          await withSpinner(
            $("save-btn"),
            editingId ? "Updating" : "Saving",
            () =>
              editingId ? getStore().update(trade) : getStore().append(trade),
          )
        )?.status === "queued",
      saved = {
        ...normalizeTrade(trade),
        ...(queued
          ? {
              pending: true,
            }
          : {}),
      },
      index = state.trades.findIndex((row) => row.id === saved.id);
    if (index >= 0) {
      state.trades[index] = saved;
    } else {
      state.trades.push(saved);
    }
    const where =
      {
        demo: " · Demo",
        local: " on device",
      }[storageMode()] || "";
    toast(
      queued
        ? "Saved · Sync pending"
        : (editingId ? "Updated" : "Saved") + where,
    );
    if (queued) {
      dispatchEvent(new Event("tj:changed"));
    } else {
      setSync("ok", syncedLabel());
    }
    if (!editingId)
      recent = {
        account: trade.account,
        instrument: trade.instrument,
        contracts: trade.contracts,
      };
    resetForm();
    onSaved();
  } catch (err) {
    toast(
      (editingId ? "Update" : "Save") +
        " failed. " +
        (err.message === "Timeout" ? "Check your connection." : err.message),
      true,
    );
    setSync("err", editingId ? "Update failed" : "Save failed");
  }
}

function clearForm() {
  showErrors([]);
  draft = false;
  preferredAccount = null;
  document
    .querySelectorAll("#trade-form details")
    .forEach((el) => (el.open = false));
  for (const id of [
    ...Object.values(FORM_FIELDS),
    ...CALC_FIELDS,
    "f-strat-custom",
    "f-notes",
  ]) {
    $(id).value = "";
    $(id).classList.remove("pos", "neg");
  }
  for (const id of [
    "strat-tags",
    "mistake-tags",
    "conf-btns",
    "outcome-btns",
  ]) {
    setPressed($(id), [], {
      multi: true,
    });
  }
  $("f-date").value = isoDate();
  $("f-contracts").value = 1;
  resetImageDrop();
  $("entry-legs").innerHTML = "";
  $("exit-legs").innerHTML = "";
  addLeg("entry", "", "", false);
  addLeg("exit", "", "", false);
  prepareEntry();
}

export const cancelEdit = () => resetForm();

function resetForm() {
  state.editingId = null;
  $("h-log-trade").textContent = "New trade";
  $("save-btn").textContent = "Save trade";
  $("cancel-edit-btn").hidden = true;
  $("edit-mode-banner").hidden = true;
  clearForm();
}

export function startEdit(id) {
  const trade = tradeById(id);
  if (!trade) {
    return;
  }
  clearForm();
  for (const [key, fieldId] of Object.entries(FORM_FIELDS)) {
    $(fieldId).value = trade[key] || "";
  }
  $("f-notes").value = trade.notes || "";
  $("entry-legs").innerHTML = "";
  $("exit-legs").innerHTML = "";
  const legs =
    trade.legs && trade.legs.entry && trade.legs.exit ? trade.legs : null;
  if (legs) {
    legs.entry.forEach((leg) =>
      addLeg("entry", leg.price, leg.contracts, false),
    );
    legs.exit.forEach((leg) => addLeg("exit", leg.price, leg.contracts, false));
  } else {
    addLeg("entry", trade.entry, trade.contracts, false);
    addLeg("exit", trade.exit, trade.contracts, false);
  }
  const strats = splitList(trade.strat);
  setPressed($("strat-tags"), strats, {
    multi: true,
  });
  $("f-strat-custom").value = strats
    .filter((name) => !STRATEGIES.includes(name))
    .join(" | ");
  setPressed($("mistake-tags"), trade.mistake || "");
  setPressed($("conf-btns"), String(trade.conf || ""));
  setPressed($("outcome-btns"), trade.outcome || "");
  if (trade.chart) {
    showImagePreview(trade.chart);
  }
  state.editingId = trade.id;
  $("h-log-trade").textContent = "Edit trade";
  recalc();
  $("edit-mode-banner").textContent =
    trade.id.startsWith("closed-") && !trade.entry
      ? "Reported result. Leave prices blank to keep the original P&L and quantity, or add both fills to recalculate."
      : "Editing a saved trade. Press Update to save.";
  $("save-btn").textContent = "Update trade";
  $("cancel-edit-btn").hidden = false;
  $("edit-mode-banner").hidden = false;
}

function resetImageDrop() {
  $("img-preview-wrap").hidden = true;
  $("img-uploading").hidden = true;
  const label = $("img-drop-label");
  label.hidden = false;
  label.className = "img-label";
  label.innerHTML =
    "Click, drag &amp; drop, or <kbd>Ctrl+V</kbd> to paste a screenshot";
}

function showImagePreview(ref) {
  const wrap = $("img-preview-wrap");
  let img = $("img-preview");
  if (!img) {
    img = document.createElement("img");
    img.id = "img-preview";
    img.alt = "Screenshot preview";
    wrap.prepend(img);
  }
  img.hidden = false;
  showImage(img, ref);
  $("img-link-display").textContent = imageLabel(ref);
  $("img-preview-wrap").hidden = false;
}

function imageMessage(text, cls) {
  const label = $("img-drop-label");
  label.hidden = false;
  label.textContent = text;
  label.className = "img-label " + cls;
}

async function uploadToImageHost(blob) {
  $("img-drop-label").hidden = true;
  $("img-uploading").hidden = false;
  $("img-preview-wrap").hidden = true;
  try {
    const ref = await uploadImage(blob);
    $("f-chart").value = ref;
    $("img-uploading").hidden = true;
    showImagePreview(ref);
  } catch (err) {
    $("img-uploading").hidden = true;
    imageMessage(
      err.name === "NeedsSignIn"
        ? "Sign in with Google again, then add the screenshot."
        : "Couldn't save the screenshot. Try again.",
      "err",
    );
  }
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

async function addImage(file) {
  if (!file) {
    return;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    imageMessage("That image is over 10 MB. Use a smaller one.", "err");
    return;
  }
  // Typed by its bytes, not its name, and with GPS, camera and other hidden details removed
  // before it's saved or uploaded anywhere.
  const blob = await cleanImageBlob(file).catch(() => null);
  if (!blob || !IMAGE_TYPES.includes(blob.type)) {
    imageMessage("Use a PNG, JPG, WebP or GIF image.", "err");
    return;
  }
  if (imageHost() !== "imgbb") {
    uploadToImageHost(blob);
    return;
  }
  $("img-drop-label").hidden = true;
  $("img-uploading").hidden = false;
  $("img-preview-wrap").hidden = true;
  const form = new FormData();
  form.append("image", blob);
  try {
    const res = await (
      await fetch(
        `https://api.imgbb.com/1/upload?key=${encodeURIComponent(state.cfg.imgbbKey)}`,
        {
          method: "POST",
          body: form,
        },
      )
    ).json();
    if (!res.success) {
      throw new Error();
    }
    $("f-chart").value = res.data.url;
    $("img-uploading").hidden = true;
    showImagePreview(res.data.url);
  } catch {
    $("img-uploading").hidden = true;
    imageMessage(
      "Upload failed. Check the imgbb key or paste a URL below.",
      "err",
    );
  }
}

const imageFromPaste = (event) =>
  [...(event.clipboardData?.items || [])]
    .find((item) => item.type.startsWith("image/"))
    ?.getAsFile() || null;

export function setupTradeForm({ afterSave }) {
  onSaved = afterSave;
  renderTags($("strat-tags"), STRATEGIES);
  renderTags($("mistake-tags"), MISTAKES);
  $("conf-btns").innerHTML = [1, 2, 3, 4, 5]
    .map(
      (level) =>
        `<button type="button" class="conf-btn" data-value="${level}" aria-pressed="false" aria-label="Confidence ${level}">${level}</button>`,
    )
    .join("");
  $("outcome-btns").innerHTML = OUTCOMES.map(
    (outcome) =>
      `<button type="button" class="out-btn ${outcome.cls}" data-value="${outcome.value}" aria-pressed="false">${outcome.label}</button>`,
  ).join("");
  $("strat-tags").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-value]");
    if (btn) {
      btn.setAttribute(
        "aria-pressed",
        String(btn.getAttribute("aria-pressed") !== "true"),
      );
    }
  });
  for (const groupId of ["mistake-tags", "conf-btns", "outcome-btns"]) {
    $(groupId).addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-value]");
      if (!btn) {
        return;
      }
      const wasOn = btn.getAttribute("aria-pressed") === "true";
      setPressed($(groupId), wasOn ? "" : btn.dataset.value);
      if (groupId === "outcome-btns") {
        recalc();
      }
    });
  }
  $("trade-form").addEventListener("input", () => {
    draft = true;
  });
  $("trade-form").addEventListener("click", (e) => {
    if (e.target.closest("button[data-value]")) draft = true;
  });
  $("side").addEventListener("click", (e) => {
    const button = e.target.closest("button[data-value]");
    if (!button) return;
    $("f-dir").value = button.dataset.value;
    recalc();
    if (!$("f-instrument").value) $("f-instrument").focus();
    else if (!readLegs("entry").length)
      $("entry-legs").querySelector("input").focus();
  });
  $("trade-form").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (!e.repeat) $("trade-form").requestSubmit();
    } else if (e.key === "Enter" && e.target.matches(".leg-price")) {
      e.preventDefault();
      if (e.target.closest(".leg-row").parentElement.childElementCount > 1)
        e.target.closest(".leg-row").querySelector(".leg-contracts").focus();
      else if (e.target.closest("#entry-legs"))
        $("exit-legs").querySelector("input").focus();
      else $("save-btn").focus();
    }
  });
  for (const id of [
    "f-instrument",
    "f-dir",
    "f-contracts",
    "f-stop",
    "f-target",
    "f-commission",
  ]) {
    $(id).addEventListener("input", recalc);
  }
  for (const kind of ["entry", "exit"]) {
    const list = $(kind + "-legs");
    list.addEventListener("input", recalc);
    list.addEventListener("click", (event) => {
      if (event.target.closest('[data-action="del-leg"]')) {
        event.target.closest(".leg-row").remove();
        if (kind === "entry" && list.childElementCount === 1)
          $("f-contracts").value =
            list.querySelector(".leg-contracts").value || 1;
        recalc();
      }
    });
    $("add-" + kind + "-leg").addEventListener("click", () => {
      draft = true;
      const first = list.querySelector(".leg-contracts");
      const total = Number($("f-contracts").value) || 1;
      if (list.childElementCount === 1) first.value = Math.max(1, total - 1);
      addLeg(kind, "", 1);
    });
  }
  $("trade-form").addEventListener("submit", (event) => {
    event.preventDefault();
    saveTrade();
  });
  $("clear-btn").addEventListener("click", () => {
    if (state.editingId) {
      resetForm();
    } else {
      clearForm();
    }
  });
  $("cancel-edit-btn").addEventListener("click", resetForm);
  const dropZone = $("img-drop-zone");
  dropZone.addEventListener("click", () => $("img-file-input").click());
  dropZone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      $("img-file-input").click();
    }
  });
  dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("over");
  });
  dropZone.addEventListener("dragleave", () =>
    dropZone.classList.remove("over"),
  );
  dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.classList.remove("over");
    const file = event.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
      addImage(file);
    }
  });
  $("img-file-input").addEventListener("change", (event) =>
    addImage(event.target.files[0]),
  );
  $("f-chart").addEventListener("change", (event) => {
    if (event.target.value) {
      showImagePreview(event.target.value);
    } else {
      resetImageDrop();
    }
  });
  document.addEventListener("paste", (event) => {
    if (!$("view-log-trade").classList.contains("active")) {
      return;
    }
    const file = imageFromPaste(event);
    if (file) {
      event.preventDefault();
      $("img-drop-zone").closest("details").open = true;
      draft = true;
      addImage(file);
    }
  });
  clearForm();
}

export function receiveChartDraft() {
  const url = new URL(location.href);
  const key = url.searchParams.get("draft");
  if (!key || state.demo || location.hash !== "#log-trade") return;
  document.documentElement.dataset.chartReady = key;
  async function receive(event) {
    if (event.origin !== location.origin || event.source !== window ||
        event.data?.chartDraft !== key) return;
    window.removeEventListener("message", receive);
    delete document.documentElement.dataset.chartReady;
    const current = new URL(location.href);
    current.searchParams.delete("draft");
    history.replaceState(history.state, "", current);
    const plan = event.data.plan;
    if (!plan || draft || state.editingId || location.hash !== "#log-trade") {
      toast("Draft unavailable. Reopen the chart panel.", true);
      return;
    }
    draft = true;
    for (const name of ["instrument","contracts","dir","stop","target"])
      $(FORM_FIELDS[name]).value = plan[name];
    for (const kind of ["entry", "exit"])
      $(kind + "-legs").querySelector(".leg-price").value = plan[kind];
    recalc();
    if (plan.shot?.startsWith("data:image/jpeg;base64,")) {
      $("save-btn").disabled = true;
      try {
        const id = crypto.randomUUID();
        const bytes = Uint8Array.from(atob(plan.shot.split(",")[1]), c => c.charCodeAt(0));
        const blob = new Blob([bytes], { type: "image/jpeg" });
        await imageDb().set(id, blob);
        if (!draft || state.editingId) return;
        $("f-chart").value = "device:" + id;
        $("img-drop-zone").closest("details").open = true;
        showImagePreview($("f-chart").value);
      } catch {
        toast("Could not attach the chart on this device.", true);
      } finally {
        $("save-btn").disabled = false;
      }
    }
  }
  window.addEventListener("message", receive);
}
