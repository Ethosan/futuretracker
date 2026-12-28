import { fundedGuide, ruleLinks } from "../ruleSources.js";
// One row per firm you have accounts with: tap to pick its icon design.
function firmIcons() {
  const firms = new Map();
  for (const a of app.accounts) if (!firms.has(firmKey(a))) firms.set(firmKey(a), a);
  if (!firms.size) return "";
  return `<div class="group-label">Firm icons</div><div class="list">${[...firms]
    .map(([k, a]) => {
      const m = firmMark(k, app.logos);
      return `<div class="item firm-icon-row">${markTile(m, 34)}<div class="grow" style="margin-left:12px"><div class="title">${esc(firmOf(a))}</div><div class="meta">${m.image ? "Your logo" : m.web ? "Brand logo" : "Built-in design"}</div></div>
        <label class="btn small">${m.image ? "Change logo" : "Upload logo"}<input type="file" accept="${LOGO_TYPES}" data-firm-logo="${esc(k)}" hidden></label>
        <button class="link" style="margin-left:12px" data-firm-icon="${esc(k)}">Designs</button></div>`;
    })
    .join("")}</div><p class="form-note">${LOGO_HINT} Every account at that firm uses it.</p>`;
}

// Settings: where data lives, places you trade from, backups, the classic view and firm rule sources.
import { cloudAvailable, CLOUD_HOME } from "../../stores/cloud.js";
import { restorableRecords, MAX_BACKUP_BYTES } from "../model.js";
import { app, saveRecords, removeRecord, syncStatus, loadAll, saveTrades } from "../store.js";
import { signalNames, cleanSignal, renameOnTrades } from "../signals.js";
import { smartConfig } from "../smart.js";
import { FIRM_PRESETS, PRESETS_CHECKED } from "../presets.js";
import { tradesToCsv } from "../../csv.js";
import { tradeToRow } from "../../trade.js";
import { sheetUrl } from "../../google/sheets.js";
import { state } from "../../state.js";
import { esc, toast, icon, info, confirmSheet, seg, $ } from "../ui.js";
import scriptSource from "../../apps-script.gs?raw";
import { receiver, setReceiving, checkExtension, onReceiver } from "../receiver.js";
import { installMode, install, isInstalled } from "../install.js";
import { openAlertsSheet } from "../sheets/alerts.js";
import { openMarkSheet } from "../sheets/mark.js";
import { firmKey, firmMark, markTile, logoId, shrinkImage, safeImage, LOGO_TYPES, LOGO_HINT } from "../marks.js";
import { firmOf } from "../status.js";
import { lookPicker, setLook, setEffects } from "../looks.js";
import { backdropPicker, setBackdrop, usePhoto, removePhoto } from "../backdrop.js";
import { alertConfig, notifyAllowed } from "../alerts.js";

function alertSummary() {
  const c = alertConfig();
  const n = ["dll", "room", "consistency", "payout", "passed"].filter((k) => c[k].on).length;
  return `${n} of 5 on${notifyAllowed() ? "" : ", notifications off"}`;
}

function installRow() {
  if (isInstalled()) return `<div class="group-label">App</div><div class="list"><div class="item"><div class="grow title">On your home screen</div></div></div>`;
  const mode = installMode();
  if (!mode) return "";
  return `<div class="group-label">App</div><div class="list"><div class="item"><div class="grow"><div class="title">Add to home screen</div>${mode === "ios" ? `<div class="meta">Share, then Add to Home Screen</div>` : ""}</div>${mode === "prompt" ? `<button class="btn small primary" data-install>Install</button>` : ""}</div></div>`;
}

function receiverText() {
  if (app.demo) return "Off in the demo";
  if (!receiver.wanted) return "Off";
  if (receiver.note) return receiver.note;
  if (!receiver.installed) return "Extension not found in this browser";
  const parts = ["Extension " + receiver.installed, receiver.on ? "on" : "waiting"];
  if (receiver.pending) parts.push(receiver.pending + " waiting to come in");
  if (receiver.last) parts.push("last at " + new Date(receiver.last).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  return parts.join(" · ");
}
let watching = false;



const MODE_LABEL = { cloud: "Floe cloud. Screenshots stay on this device", google: "Google Drive (your own sheet)", sheet: "Google Sheet via Apps Script", local: "This device only", demo: "Demo, nothing is saved" };

export function renderSettings(root, arg) {
  const smart = smartConfig(app.settings);
  if (!watching) {
    watching = true;
    onReceiver(() => {
      const el = document.querySelector("[data-receive]")?.closest(".item")?.querySelector(".meta");
      if (el) el.textContent = receiverText();
    });
  }
  const s = syncStatus();
  const locs = app.settings.locations || [];
  const sigs = signalNames(app.settings);
  root.innerHTML = `
    <div class="topbar"><div><h1>Settings</h1></div></div>
    ${lookPicker()}
    ${backdropPicker()}
    <div data-sandbox-billing hidden></div>
    <div class="group-label">Your data</div>
    <div class="list">
      <div class="item"><div class="grow"><div class="title">Saved to</div><div class="meta">${esc(MODE_LABEL[s.mode] || "Not set up")}</div></div>
        ${s.mode === "google" && state.cfg?.spreadsheetId ? `<a class="btn small" href="${esc(sheetUrl(state.cfg.spreadsheetId))}" target="_blank" rel="noopener noreferrer">Open sheet</a>` : ""}</div>
      <div class="item"><div class="grow"><div class="title">Accounts and payouts</div><div class="meta">${esc(
        { synced: s.mode === "cloud" ? "Synced with Floe cloud" : "Synced with your sheet", device: s.mode === "local" ? "Kept on this device" : "Kept on this device", offline: "Waiting to sync", error: "Couldn't sync, kept on this device", "old-script": "Kept on this device until the Apps Script is updated", idle: "Not synced yet" }[s.meta] || "—",
      )}${s.pending ? ` · ${s.pending} waiting` : ""}</div></div><button class="btn small" data-sync>${icon("sync", 'style="width:15px;height:15px"')} Sync</button></div>
      ${(s.mode === "google" || s.mode === "local") && cloudAvailable() ? `<button class="item" data-move-cloud><div class="grow"><div class="title">Move to Floe cloud</div><div class="meta" data-move-meta>Same journal on every device, except screenshots</div></div>${icon("chev", 'class="chev"')}</button>` : ""}
      ${(s.mode === "google" || s.mode === "local") && !cloudAvailable() ? `<a class="item" href="${CLOUD_HOME}"><div class="grow"><div class="title">Floe cloud</div><div class="meta">Open floejournal.com to move your journal to Floe cloud</div></div>${icon("chev", 'class="chev"')}</a>` : ""}
      <a class="item" href="/classic.html#settings"><div class="grow"><div class="title">Change where data is saved</div></div>${icon("chev", 'class="chev"')}</a>
    </div>
    ${s.mode === "local" ? `<p class="caption">On this device only, your phone and computer each keep their own copy. Connect Google Drive in the classic view to use the same journal everywhere.</p>` : ""}

    <div class="group-label">Trading day${info(app.settings.dayMode === "device" ? "A trade counts on the date this phone shows when it closes." : "A trading day runs 6 PM to 5 PM New York time, like your firms count it. A trade in the early hours in Asia counts toward the New York day it belongs to.")}</div>
    <div class="f-seg" role="group" aria-label="Trading day" style="--n:2;--i:${app.settings.dayMode === "device" ? 1 : 0}"><i class="thumb" aria-hidden="true"></i>${[["session", "Futures session"], ["device", "Phone's calendar"]].map(([v, l]) => `<button type="button" data-daymode="${v}" aria-pressed="${(app.settings.dayMode === "device" ? "device" : "session") === v}">${l}</button>`).join("")}</div>

    <div class="group-label">Smart help</div>
    <div class="list">${[
      ["size", "Size limit for today", "Contracts your stop allows"],
      ["habits", "Habit tags", "Revenge trades and overtrading"],
      ...(smart.habits ? [["reviewHabits", "Review tags first", smart.reviewHabits ? "You approve each tag" : "Tags go on by themselves"]] : []),
      ["hours", "Worst-hours warning", "In hours you usually lose"],
      ["recap", "Monday recap", "Last week in a few lines"],
    ]
      .map(([k, t, d]) => `<div class="item"><div class="grow"><div class="title">${t}</div><div class="meta">${d}</div></div><input type="checkbox" class="toggle" data-smart-set="${k}" aria-label="${t}" ${smart[k] ? "checked" : ""}></div>`)
      .join("")}</div>

    <div class="group-label">Alerts</div>
    <div class="list"><button class="item" data-alerts><div class="grow"><div class="title">Rule alerts</div><div class="meta">${esc(alertSummary())}</div></div>${icon("chev", 'style="width:16px;height:16px;color:var(--text3)"')}</button></div>

    ${firmIcons()}

    <div class="group-label">Places you trade from</div>
    <div class="list">${locs
      .map((l) => `<div class="item"><div class="grow">${esc(l)}${app.settings.defaultLocation === l ? ` <span class="pill">Default</span>` : ""}</div>
        <button class="link" data-default="${esc(l)}">${app.settings.defaultLocation === l ? "Clear default" : "Make default"}</button>
        <button class="link" style="color:var(--neg);margin-left:12px" data-remove-loc="${esc(l)}">Remove</button></div>`)
      .join("")}
      <form class="item" data-add-loc><input name="loc" class="text-input grow" placeholder="Add a place, e.g. Camp"><button class="btn small">Add</button></form>
    </div>

    <div class="group-label" id="signals">Your signals${info("What can trigger a trade. Pick one or more when you log it, then see which ones pay under Insights, Signals. Removing a signal keeps it on trades already tagged.")}</div>
    <div class="list">${sigs
      .map((n) => `<div class="item"><div class="grow">${esc(n)}</div>
        <button class="link" data-sig-rename="${esc(n)}">Rename</button>
        <button class="link" style="color:var(--neg);margin-left:12px" data-sig-remove="${esc(n)}">Remove</button></div>`)
      .join("")}
      <form class="item" data-add-sig><input name="sig" class="text-input grow" maxlength="40" placeholder="Add a signal, e.g. VWAP reclaim"><button class="btn small">Add</button></form>
    </div>

    <div class="group-label">Trades in automatically${info("Receive TradeSystem closes or watch an export folder in Recorder for Tradovate, TradingView Paper Trading and NinjaTrader. Keep the Recorder folder tab open while exporting. A new account ID becomes an account, with the firm, plan and size read from its name.")}</div>
    <div class="list">
      <div class="item"><div class="grow"><div class="title">Take trades from the extension</div><div class="meta">${esc(receiverText())}</div></div>
        <input type="checkbox" class="toggle" data-receive aria-label="Take trades from the extension" ${receiver.wanted ? "checked" : ""} ${app.demo ? "disabled" : ""}></div>
      <a class="item" href="https://floejournal.com/extension" target="_blank" rel="noopener"><div class="grow"><div class="title">Download Floe Recorder</div><div class="meta">Desktop browser setup and installation check</div></div>${icon("chev", 'class="chev"')}</a>
      <a class="item" href="/classic.html?connect=extension#trade-log"><div class="grow"><div class="title">Set up the extension or import history</div></div>${icon("chev", 'class="chev"')}</a>
      <a class="item" href="/classic.html#heatmap"><div class="grow"><div class="title">Classic view</div></div>${icon("chev", 'class="chev"')}</a>
    </div>

    <details class="fold"><summary><span>Backups</span></summary>
    <div class="list">
      <button class="item" data-export-csv><div class="grow"><div class="title">Export trades (CSV)</div></div></button>
      <button class="item" data-export-json><div class="grow"><div class="title">Export everything (JSON)</div></div></button>
      <label class="item" style="cursor:pointer"><div class="grow"><div class="title">Restore accounts and payouts</div></div><input type="file" accept="application/json,.json" data-import hidden></label>
    </div></details>

    ${s.mode === "sheet" ? `<div class="group-label">Apps Script</div><div class="card"><p class="small" style="margin-top:0">To sync accounts and payouts through your Apps Script, open your sheet, go to Extensions, Apps Script, replace the code with this version, then deploy a new version.</p><button class="btn small" data-copy-script>Copy script</button></div>` : ""}

    ${app.plans.length ? `<details class="fold"><summary><span>Your saved plans</span><span class="num">${app.plans.length}</span></summary>
    <div class="list">${app.plans
      .map((t) => `<div class="item"><div class="grow"><div class="title">${esc([t.firmName, t.planName, t.size ? Math.round(t.size / 1000) + "K" : ""].filter(Boolean).join(" "))}</div><div class="meta">${esc([t.rules?.eval?.target && "Target $" + t.rules.eval.target, t.rules?.eval?.dd && "Drawdown $" + t.rules.eval.dd, t.rules?.funded?.payoutCap && "Payout cap $" + t.rules.funded.payoutCap].filter(Boolean).join(" · ") || "Rules saved")}</div></div><button class="link neg" data-del-plan="${esc(t.id)}">Delete</button></div>`)
      .join("")}</div></details>` : ""}

    <details class="fold"><summary><span>Firm rules</span><span class="num">${FIRM_PRESETS.length} firms</span></summary>
    <div class="list">${FIRM_PRESETS.map(
      (f) => `<details class="item" style="display:block"><summary class="row between" style="cursor:pointer;list-style:none"><span class="title">${esc(f.name)}</span><span class="meta">${f.plans.length} ${f.plans.length === 1 ? "plan" : "plans"}</span></summary>
        <div class="small muted" style="margin-top:8px">${f.plans.map((p) => `<div style="margin:6px 0"><b>${esc(p.name)}</b> · ${p.sizes.map((x) => esc(Math.round(x.size / 1000) + "K" + (x.price ? " $" + x.price : ""))).join(", ")}<div class="meta">Checked ${esc(p.checked || PRESETS_CHECKED)}</div>${p.notes ? `<div class="faint">${esc(p.notes)}</div>` : ""}${fundedGuide(p)}${ruleLinks(f.id, p.id)}</div>`).join("")}</div></details>`,
    ).join("")}</div></details>

    ${installRow()}
    <div class="group-label">About</div>
    <div class="list">
      <a class="item" href="/support" target="_blank" rel="noopener"><div class="grow"><div class="title">Help and support</div></div>${icon("chev", 'class="chev"')}</a>
      <a class="item" href="/support#contact" target="_blank" rel="noopener"><div class="grow"><div class="title">Report a bug</div></div>${icon("chev", 'class="chev"')}</a>
      <a class="item" href="/app?demo"><div class="grow"><div class="title">Try the demo</div></div>${icon("chev", 'class="chev"')}</a>
      <div class="item"><img src="/icon.svg" width="36" height="36" alt="" style="border-radius:9px;flex:none"><div class="grow"><div class="title">Version</div></div><span class="meta">${esc(typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "")}</span></div>
    </div>
  `;
  root.onchange = async (e) => {
    if (e.target.matches?.("[data-bg-photo]")) {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await usePhoto(file);
        toast("Background set");
      } catch {
        toast("That photo is too big to keep on this phone. Try a smaller one.", true);
      }
      return renderSettings(root);
    }
    const k = e.target.dataset?.firmLogo;
    if (!k) return;
    try {
      const image = safeImage(await shrinkImage(e.target.files[0]));
      const prev = app.logos.find((r) => r.id === logoId("firm", k));
      await saveRecords([{ ...(prev || {}), id: logoId("firm", k), kind: "logo", scope: "firm", key: k, image, glyph: prev?.glyph || "", color: prev?.color || "", style: prev?.style || "" }]);
      toast("Logo saved");
    } catch (err) {
      toast(err.message, true);
    }
  };
  root.querySelector("[data-effects]").onchange = (e) => setEffects(e.target.checked);
  if (import.meta.env?.VITE_FLOE_BILLING_SANDBOX === "true" && s.mode === "cloud") {
    const panel=root.querySelector("[data-sandbox-billing]");
    import("../billing.js").then(({showSandboxBilling})=>showSandboxBilling(panel)).catch(()=>{});
  }
  root.onclick = async (e) => {
    const pick = e.target.closest("[data-pick-look]");
    if (pick) {
      const b = pick.getBoundingClientRect();
      return setLook(pick.dataset.pickLook, e.clientX || b.left + b.width / 2, e.clientY || b.top + b.height / 2, () => {
        root.querySelectorAll("[data-pick-look]").forEach((c) => c.setAttribute("aria-pressed", String(c === pick)));
        pick.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    }
    const bg = e.target.closest("[data-pick-bg]");
    if (bg) {
      setBackdrop(bg.dataset.pickBg);
      return root.querySelectorAll("[data-pick-bg]").forEach((c) => c.setAttribute("aria-pressed", String(c === bg)));
    }
    if (e.target.closest("[data-bg-remove]")) {
      removePhoto();
      return renderSettings(root);
    }
    if (e.target.closest("[data-alerts]")) return openAlertsSheet();
    const fi = e.target.closest("[data-firm-icon]")?.dataset.firmIcon;
    if (fi) {
      const a = app.accounts.find((x) => firmKey(x) === fi);
      return a && openMarkSheet(a, { scope: "firm" });
    }
    const dp = e.target.closest("[data-del-plan]")?.dataset.delPlan;
    if (dp) {
      const t = app.plans.find((x) => x.id === dp);
      if (t && (await confirmSheet("Delete this saved plan?", "Accounts that used it keep their rules."))) {
        await removeRecord(t);
        toast("Saved plan deleted");
      }
      return;
    }
    if (e.target.closest("[data-install]")) {
      if (await install()) toast("Added to your home screen");
      return renderSettings(root);
    }
    const dm = e.target.closest("[data-daymode]")?.dataset.daymode;
    if (dm) {
      await saveRecords({ ...app.settings, dayMode: dm });
      toast(dm === "device" ? "Days follow this phone's calendar" : "Days follow the futures session");
      return renderSettings(root);
    }
    if (e.target.closest("[data-move-cloud]")) {
      const meta = root.querySelector("[data-move-meta]");
      const { moveToCloud } = await import("../cloud-move.js");
      try {
        const n = await moveToCloud({ onStep: (t) => meta && (meta.textContent = t + "…") });
        toast(`Moved ${n.trades} trades to Floe cloud`);
        location.reload();
      } catch (err) {
        if (meta) meta.textContent = err.name === "NeedsSignIn" ? "Google sign-in didn't finish. Try again." : err.message;
      }
      return;
    }
    if (e.target.closest("[data-sync]")) {
      await loadAll();
      toast(syncStatus().meta === "synced" ? "Synced" : "Saved on this device");
    }
    const def = e.target.closest("[data-default]")?.dataset.default;
    if (def != null) await saveRecords({ ...app.settings, defaultLocation: app.settings.defaultLocation === def ? "" : def });
    const rm = e.target.closest("[data-remove-loc]")?.dataset.removeLoc;
    if (rm != null) await saveRecords({ ...app.settings, locations: locs.filter((l) => l !== rm), defaultLocation: app.settings.defaultLocation === rm ? "" : app.settings.defaultLocation });
    const sigRm = e.target.closest("[data-sig-remove]")?.dataset.sigRemove;
    if (sigRm != null) await saveRecords({ ...app.settings, signals: sigs.filter((n) => n !== sigRm) });
    const sigRn = e.target.closest("[data-sig-rename]")?.dataset.sigRename;
    if (sigRn != null) {
      const to = cleanSignal(prompt("New name for this signal", sigRn));
      if (to && to !== sigRn) {
        if (sigs.some((n) => n !== sigRn && n.toLowerCase() === to.toLowerCase())) return toast("You already have a signal with that name", true);
        const changed = renameOnTrades(app.trades, sigRn, to);
        await saveRecords({ ...app.settings, signals: sigs.map((n) => (n === sigRn ? to : n)) });
        if (changed.length) await saveTrades(changed);
        toast(changed.length ? `Renamed on ${changed.length} ${changed.length === 1 ? "trade" : "trades"}` : "Renamed");
      }
    }
    if (e.target.closest("[data-export-csv]")) download("trades.csv", tradesToCsv(app.trades), "text/csv");
    if (e.target.closest("[data-export-json]"))
      download(
        "floe-backup.json",
        JSON.stringify({ app: "floe", version: 2, exportedAt: new Date().toISOString(), trades: app.trades.map(tradeToRow), records: app.meta.everything() }, null, 1),
        "application/json",
      );
    if (e.target.closest("[data-copy-script]")) {
      await navigator.clipboard.writeText(scriptSource);
      toast("Script copied");
    }
  };
  $("[data-add-sig]", root).onsubmit = async (e) => {
    e.preventDefault();
    const v = cleanSignal(e.target.sig.value);
    if (!v) return;
    if (sigs.some((n) => n.toLowerCase() === v.toLowerCase())) return toast("That signal is already on your list");
    await saveRecords({ ...app.settings, signals: [...sigs, v] });
  };
  if (arg === "signals") requestAnimationFrame(() => root.querySelector("#signals")?.scrollIntoView({ block: "start" }));
  $("[data-add-loc]", root).onsubmit = async (e) => {
    e.preventDefault();
    const v = e.target.loc.value.trim();
    if (v && !locs.includes(v)) await saveRecords({ ...app.settings, locations: [...locs, v] });
  };
  for (const el of root.querySelectorAll("[data-smart-set]"))
    el.onchange = async () => {
      await saveRecords([{ ...app.settings, smart: { ...smartConfig(app.settings), [el.dataset.smartSet]: el.checked } }]);
      renderSettings(root);
    };
  const rx = $("[data-receive]", root);
  if (rx)
    rx.onchange = () => {
      setReceiving(rx.checked);
      checkExtension();
      rx.closest(".item").querySelector(".meta").textContent = receiverText();
    };
  $("[data-import]", root).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw Error("That file is too big to be a Floe backup.");
      const data = JSON.parse(await file.text());
      const recs = restorableRecords(data);
      if (!recs.length) throw Error("No accounts or payouts in that file.");
      if (!(await confirmSheet("Restore from backup?", `Adds or updates ${recs.length} records. Newer edits on this journal are kept.`, "Restore"))) return;
      await saveRecords(recs.filter((r) => !app.meta.everything().some((x) => x.id === r.id && (x.updatedAt || "") > (r.updatedAt || ""))));
      toast("Restored");
    } catch (err) {
      toast(err.message, true);
    }
  };
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
