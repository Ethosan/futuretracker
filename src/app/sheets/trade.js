import { openExecution } from "../views/execution.js";
import { countsAsTrade } from "../../trade.js";
// Log or edit a trade. Fast path: account, instrument, side, size, entry and exit. Everything else is optional.
import { INSTRUMENTS, SESSIONS, STRATEGIES, MISTAKES } from "../../constants.js";
import { tradingToday, momentIn, isoLocal } from "../market.js";
import { computeTrade, outcomeOf } from "../../trade.js";
import { isoDate, splitList } from "../../format.js";
import { app, saveTrade, deleteTrade, saveRecords } from "../store.js";
import { ACTIVE, STATUS } from "../model.js";
import { isGamble } from "../analytics.js";
import { accountPicker, bindAccountPicker, setValue as setAccount } from "./acct-picker.js";
import { signalsOf, signalsByUse, cleanSignal, signalNames } from "../signals.js";
import { openSheet, esc, chips, chipValues, bindChips, seg, segValue, bindSeg, usd, cls, toast, confirmSheet, $ } from "../ui.js";
import { recordedContract } from "../../contracts.js";
import { formatDate } from "../../intl.js";

const CONDITIONS = ["Trending", "Ranging", "Choppy", "Volatile", "News"];
export const EMOTIONS = ["Calm", "Focused", "Confident", "Patient", "FOMO", "Revenge", "Fearful", "Anxious", "Greedy", "Impatient", "Frustrated", "Overconfident", "Hesitant", "Tired", "Bored"];

// The session from the entry time on this device, read in New York time.
export function guessSession(date, time) {
  if (!date || !time) return "";
  const local = momentIn(date, time);
  if (!local) return "";
  const ny = Number(formatDate(local, "en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }));
  if (ny >= 18 || ny < 3) return "Asia";
  if (ny < 8) return "London";
  if (ny < 12) return "NY AM";
  if (ny < 17) return "NY PM";
  return "Overnight";
}

const nowTime = () => new Date().toTimeString().slice(0, 5);

// "2026-03-19T10:58:00+08:00" from a date and a time on this device. An exit before the entry is the next day.
export function stamp(date, time, after = "") {
  if (!date || !time) return "";
  const d = momentIn(date, time);
  if (!d) return "";
  const start = after ? momentIn(date, after) : null;
  if (start && d < start) d.setDate(d.getDate() + 1);
  return isoLocal(d);
}

// Puts a scanned trade's values into the form: prices, size, side and times. Anything not read stays as it was.
function applyFill(body, fill) {
  const el = body.elements;
  const set = (name, v) => {
    if (v != null && v !== "" && el[name]) el[name].value = String(v);
  };
  set("contracts", fill.contracts);
  set("entry", fill.entry);
  set("exit", fill.exit);
  set("stop", fill.stop);
  set("target", fill.target);
  set("chart", fill.chart);
  set("entryTime", fill.entryTime);
  set("exitTime", fill.exitTime);
  set("date", fill.date);
  set("commission", fill.fees);
  if (fill.dir) body.querySelector(`[data-seg="dir"] button[data-v="${fill.dir}"]`)?.click();
  // Only a P&L was read: switch to the P&L-only form and put it there.
  if ((!fill.entry || !fill.exit) && fill.netPnl != null) {
    body.querySelector("[data-toggle-pnl]")?.click();
    set("netPnl", fill.netPnl);
    set("contracts2", fill.contracts);
  }
}

export function openTradeSheet(existing = null, preset = {}) {
  const t = existing ? { ...existing } : null;
  let recent = {};
  try {
    recent = JSON.parse(localStorage.getItem("tj2_last") || "{}");
  } catch {}
  const tradable = app.accounts.filter((a) => t || ACTIVE.has(a.status));
  const account = t?.account ?? preset.account ?? (tradable.some((a) => a.label === recent.account) ? recent.account : tradable[0]?.label || "Live");
  // A trade read from a screenshot arrives as preset.fill; it fills the form, and you check it before saving.
  const fill = preset.fill || null;
  const instrument = t?.instrument || fill?.instrument || recent.instrument || "MNQ";
  const isBt = t ? t.backtest === "1" || t.backtest === true : !!preset.backtest;
  const hasLegs = !!(t?.legs && ((t.legs.entry?.length || 0) > 1 || (t.legs.exit?.length || 0) > 1));
  const pnlOnly = t ? !t.entry || !t.exit : false;
  const locations = app.settings.locations || [];
  const loc = t ? t.location || "" : app.settings.defaultLocation || recent.location || "";
  const strats = splitList(t?.strat);
  const mistakes = splitList(t?.mistake).filter((m) => m !== "None");
  const allStrats = [...new Set([...STRATEGIES, ...strats])];
  // Signals: what triggered the trade. Yours, most used first; six show, the rest wait under More.
  const sigs = signalsOf(t);
  const sigOrder = [...new Set([...signalsByUse(app.settings, app.trades), ...sigs])];
  const sigTop = sigOrder.length > 8 ? sigOrder.slice(0, 6) : sigOrder;
  const sigRest = sigOrder.slice(sigTop.length);
  // Most used first, so the likely choice is one tap away.
  const tally = (pick) => {
    const m = new Map();
    for (const x of app.trades) for (const v of pick(x)) m.set(v, (m.get(v) || 0) + 1);
    return m;
  };
  const byUse = (list, counts) => [...list].sort((x, y) => (counts.get(y) || 0) - (counts.get(x) || 0));
  const accUse = tally((x) => [x.account || ""]);
  // Most used first, the last one you logged to on top; the picker groups them by firm.
  const pickList = byUse(tradable.map((a) => a.label), accUse);
  if (recent.account) pickList.sort((x, y) => (y === recent.account) - (x === recent.account));
  const pickAccounts = pickList.map((v) => tradable.find((a) => a.label === v));
  const stratOrder = byUse(allStrats, tally((x) => splitList(x.strat)));
  const emoOrder = byUse(EMOTIONS, tally((x) => (x.emo || "").split(" + ").map((e) => e.trim())));
  const emos = EMOTIONS.filter((e) => (t?.emo || "").toLowerCase().includes(e.toLowerCase()));
  const plan = t ? (isGamble(t) ? "gamble" : t.adherence || "") : "";
  const instruments = [...new Set([...INSTRUMENTS, instrument])];

  const body = document.createElement("form");
  body.noValidate = true;
  body.onsubmit = event => event.preventDefault();
  body.className = "trade-entry";
  body.innerHTML = `
    <div class="pnl-preview"><div class="pnl-label">Net P&amp;L</div><div class="v num" data-pnl>$0</div><div class="s" data-pnl-sub></div></div>
    ${fill ? `<p class="scan-note">${fill.picture ? `<img src="${esc(fill.picture)}" alt="">` : ""}<span>${esc(fill.note || "Filled in from your screenshot. Check each number before you save.")}</span></p>` : ""}
    ${t ? "" : '<button type="button" class="cx-btn block" data-paste-trade>Paste TradeSystem trades</button>'}
    <div class="seg kind-seg" data-seg="kind"><button type="button" data-v="live" aria-pressed="${!isBt}">Live</button><button type="button" data-v="bt" aria-pressed="${isBt}">Backtest</button></div>
    ${accountPicker(pickAccounts, account)}
    ${t ? '<p class="form-note" data-account-change role="status" hidden></p>' : ""}
    <div class="scan-progress" data-scan-progress hidden><span></span><b>Reading the screenshot</b></div>
    <div class="trade-side"><select aria-label="Instrument" name="instrument">${instruments.map(v=>'<option'+(v===instrument?" selected":"")+'>'+esc(v)+'</option>').join("")}</select>
    <div class="seg big" data-seg="dir"><button type="button" data-v="Long" class="long" aria-pressed="${t?.dir === "Long"}">▲ Long</button><button type="button" data-v="Short" class="short" aria-pressed="${t?.dir === "Short"}">▼ Short</button></div></div>
    <div class="form-group" data-prices ${pnlOnly ? "hidden" : ""}>
      <div class="field"><label for="tf-qty">Contracts</label><div class="stepper"><button type="button" data-step="-1" aria-label="One fewer">−</button><input id="tf-qty" name="contracts" inputmode="numeric" value="${esc(t?.contracts || recent.contracts || 1)}" ${hasLegs ? "readonly" : ""}><button type="button" data-step="1" aria-label="One more">+</button></div></div>
      <div class="field"><label for="tf-entry">Entry</label><input id="tf-entry" name="entry" inputmode="decimal" placeholder="Price" value="${esc(t?.entry || "")}" ${hasLegs ? "readonly" : ""}></div>
      <div class="field"><label for="tf-exit">Exit</label><input id="tf-exit" name="exit" inputmode="decimal" placeholder="Price" value="${esc(t?.exit || "")}" ${hasLegs ? "readonly" : ""}></div>
      <div class="field"><label for="tf-stop">Stop (optional)</label><input id="tf-stop" name="stop" placeholder="Add to calculate R" inputmode="decimal" value="${esc(t?.stop || "")}"></div>
    </div>
    <div class="form-group" data-pnlonly ${pnlOnly ? "" : "hidden"}>
      <div class="field"><label for="tf-pnl">Net P&amp;L</label><input id="tf-pnl" name="netPnl" inputmode="decimal" placeholder="−125" value="${esc(pnlOnly && t ? t.netPnl : "")}"></div>
      <div class="field"><label for="tf-qty2">Contracts</label><input id="tf-qty2" name="contracts2" inputmode="numeric" value="${esc(t?.contracts || "")}"></div>
    </div>
    <div class="row sheet-links"><button type="button" class="link small" data-toggle-pnl>${pnlOnly ? "Use prices" : "Enter net amount"}</button><button type="button" class="link small" data-new-acct>+ New account</button>${t ? "" : `<label class="link small scan-btn"><input type="file" accept="image/*" data-scan hidden>Read a screenshot</label>`}</div>
    <details class="fold"><summary>Times, expiry, target &amp; fees</summary>
      <div class="form-group" data-prices2 ${pnlOnly ? "hidden" : ""}>
        <div class="field"><label for="tf-target">Target</label><input id="tf-target" name="target" inputmode="decimal" value="${esc(t?.target || "")}"></div>
        <div class="field"><label for="tf-fees">Fees</label><input id="tf-fees" name="commission" inputmode="decimal" placeholder="0" value="${esc(t?.commission || "")}"></div>
      </div>
      <div class="field"><label for="tf-contract">Contract</label><input id="tf-contract" name="contract" autocomplete="off" autocapitalize="characters" placeholder="MNQH7" value="${esc(t?.contract || fill?.contract || "")}"></div>
      <div class="form-group">
        <div class="field"><label for="tf-date">Date</label><input id="tf-date" name="date" type="date" value="${esc(t?.date || preset.date || tradingToday())}"></div>
        <div class="field"><label for="tf-in">Entry time</label><input id="tf-in" name="entryTime" type="time" value="${esc(t?.entryTime || (t ? "" : nowTime()))}"></div>
        <div class="field"><label for="tf-out">Exit time</label><input id="tf-out" name="exitTime" type="time" value="${esc(t?.exitTime || "")}"></div>
        <div class="field"><label for="tf-session">Session</label><select id="tf-session" name="session"><option value="">Auto</option>${SESSIONS.map((x) => `<option ${t?.session === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      </div>
      <p class="form-note">Use device time. An earlier exit rolls to the next day.</p>
    </details>
    <details class="fold"><summary>Notes &amp; chart</summary>
      <div class="form-group">
        <div class="field stack"><label for="tf-thesis">Why</label><textarea id="tf-thesis" name="thesis" rows="2">${esc(t?.thesis || "")}</textarea></div>
        <div class="field stack"><label for="tf-lesson">Lesson</label><textarea id="tf-lesson" name="lesson" rows="2">${esc(t?.lesson || "")}</textarea></div>
        <div class="field stack"><label for="tf-notes">Notes</label><textarea id="tf-notes" name="notes" rows="2">${esc(t?.notes || "")}</textarea></div>
        <div class="field"><label for="tf-ct">Copy trader</label><input id="tf-ct" name="ct" placeholder="None" value="${esc(t?.ct || "")}"></div>
        <div class="field"><label for="tf-chart">Chart link</label><input id="tf-chart" name="chart" type="url" placeholder="https://" value="${esc(t?.chart || "")}"></div>
        ${t?.emo && !EMOTIONS.some((e) => t.emo.toLowerCase() === e.toLowerCase()) ? `<div class="field"><label for="tf-emo">Feeling note</label><input id="tf-emo" name="emoText" value="${esc(t.emo)}"></div>` : ""}
      </div>
    </details>
    <details class="fold"><summary>Setup, grade &amp; signals</summary>
    <label class="toggle-row">
      <span class="grow">Exclude from trade stats<small class="stats-explanation">Keep the gain or loss in your account. Skip trade counts, win rate, streaks and strategy stats.</small></span>
      <input type="checkbox" class="toggle" name="excludeFromStats" ${t && !countsAsTrade(t) ? "checked" : ""}>
    </label>
    <div class="strip">
      ${seg("plan", [{ v: "followed", l: "✓ Plan" }, { v: "broke", l: "✗ Broke" }, { v: "gamble", l: "Gamble" }], plan, { optional: true })}
      ${seg("grade", ["A", "B", "C", "D"].map((g) => ({ v: g, l: g })), t?.grade || "", { optional: true })}
      ${chips("strat", stratOrder.slice(0, 4), strats, { multi: true })}
      ${chips("emo", emoOrder.slice(0, 4), emos, { multi: true })}
    </div>
    <div class="sig-block">
      <div class="group-label">What triggered it</div>
      ${chips("signal", sigTop, sigs, { multi: true })}
      <button type="button" class="link small sig-new" data-sig-new>+ Your own signal</button>
      <div class="row sig-add" data-sig-add hidden><input name="newSignal" class="text-input grow" placeholder="Signal name, e.g. VWAP reclaim" maxlength="40" enterkeyhint="done"><button type="button" class="btn small" data-sig-save>Add</button></div>
    </div>
    </details>
    <details class="fold" data-more><summary>Location, conditions &amp; mistakes</summary>
      <div class="group-label">Place</div>
      ${chips("location", [...new Set([...locations, ...(loc && !locations.includes(loc) ? [loc] : [])])], loc ? [loc] : [])}
      <div class="row" style="margin:6px 2px 0"><input name="newLocation" class="text-input grow" placeholder="Add a place"><button type="button" class="btn small" data-add-loc>Add</button></div>
      <div class="group-label">Conditions</div>
      ${chips("condition", [...new Set([...CONDITIONS, ...(t?.marketCondition ? [t.marketCondition] : [])])], t?.marketCondition ? [t.marketCondition] : [])}
      <div class="group-label">Confidence</div>
      ${seg("conf", [1, 2, 3, 4, 5].map((n) => ({ v: String(n), l: String(n) })), t?.conf ? String(t.conf) : "", { optional: true })}
      <div class="group-label">More feelings</div>
      ${chips("emo", emoOrder.slice(4), emos, { multi: true })}
      <div class="group-label">More setups</div>
      ${chips("strat", stratOrder.slice(4), strats, { multi: true })}
      ${sigRest.length ? `<div class="group-label">More signals</div>${chips("signal", sigRest, sigs, { multi: true })}` : ""}
      <div class="group-label">Mistakes</div>
      ${chips("mistake", MISTAKES.filter((m) => m !== "None"), mistakes, { multi: true })}
    </details>
    <p class="form-error" data-error role="alert" hidden></p>
    ${t ? `<button type="button" class="btn block danger" style="margin-top:20px" data-delete>Delete trade</button>` : ""}
  `;
  bindChips(body);
  bindAccountPicker(body, pickAccounts, value => {
    if(t){
      const note=$("[data-account-change]",body);
      note.hidden=value===t.account;
      note.textContent="Save to move this trade from "+t.account+" to "+value+".";
    }
    update();
  });
  bindSeg(body, () => update());
  const f = (n) => body.elements[n];
  let pnlMode = pnlOnly;

  function calc() {
    const ins = f("instrument").value;
    const dir = segValue(body, "dir");
    if (pnlMode) {
      const net = parseFloat(f("netPnl").value);
      return { net: isNaN(net) ? null : net, gross: isNaN(net) ? null : net, contracts: parseInt(f("contracts2").value, 10) || 0 };
    }
    if (hasLegs) {
      const c = computeTrade({
        entryLegs: t.legs.entry || [],
        exitLegs: t.legs.exit || [],
        contracts: t.contracts,
        stop: parseFloat(f("stop").value) || 0,
        target: parseFloat(f("target").value) || 0,
        instrument: ins,
        dir,
        commission: f("commission").value,
      });
      // Split fills can't be edited here, so the recorded result stands unless fees change.
      if (f("commission").value === (t.commission || "")) return { ...c, net: t.netPnl, gross: Number(String(t.grossPnl).replace(/[$,]/g, "")) || t.netPnl, r: c.maxRisk ? t.netPnl / c.maxRisk : null };
      return c;
    }
    const entry = parseFloat(f("entry").value),
      exit = parseFloat(f("exit").value),
      qty = parseInt(f("contracts").value, 10) || 0;
    const c = computeTrade({
      entryLegs: entry ? [{ price: entry, contracts: qty }] : [],
      exitLegs: exit ? [{ price: exit, contracts: qty }] : [],
      contracts: qty,
      stop: parseFloat(f("stop").value) || 0,
      target: parseFloat(f("target").value) || 0,
      instrument: ins,
      dir,
      commission: f("commission").value,
    });
    // An imported or older trade keeps its recorded P&L while only notes and tags change.
    if (t && !pnlOnly && f("entry").value === String(t.entry ?? "") && f("exit").value === String(t.exit ?? "") && f("contracts").value === String(t.contracts ?? "") && f("commission").value === String(t.commission ?? "") && ins === t.instrument && dir === t.dir)
      return { ...c, net: t.netPnl, gross: Number(String(t.grossPnl).replace(/[$,]/g, "")) || t.netPnl, r: c.maxRisk ? t.netPnl / c.maxRisk : null };
    return c;
  }
  function update() {
    $("[data-error]", body).hidden = true;
    const c = calc();
    const el = $("[data-pnl]", body);
    el.textContent = c.net == null || (!pnlMode && !segValue(body,"dir")) ? "—" : usd(c.net);
    el.className = "v num " + (el.textContent === "—" ? "" : cls(c.net));
    const sub = [];
    if (c.r != null && isFinite(c.r)) sub.push((c.r >= 0 ? "+" : "") + c.r.toFixed(2) + "R");
    if (c.maxRisk) sub.push("Risk " + usd(c.maxRisk, { sign: false, cents: false }));
    if (!pnlMode && !segValue(body,"dir")) sub.splice(0,sub.length,"Choose Long or Short");
    else if (c.net == null) sub.push(pnlMode ? "Enter the net result" : "Enter entry and exit prices");
    $("[data-pnl-sub]", body).textContent = sub.join(" · ");
    // Save waits for a side and prices, or a P&L.
    const done = sheet?.querySelector('[data-x="done"]');
    if (done) done.disabled = c.net == null || (!pnlMode && !segValue(body, "dir"));
    if (!f("session").value) f("session").options[0].textContent = "Auto · " + (guessSession(f("date").value, f("entryTime").value) || "—");
  }
  // A signal of your own: picked on this trade straight away and kept for the next ones.
  function addSignal() {
    const v = cleanSignal(f("newSignal").value);
    if (!v) return;
    const group = $('[data-chips="signal"]', body);
    const have = [...body.querySelectorAll('[data-chips="signal"] .chip')].find((c) => c.dataset.v.toLowerCase() === v.toLowerCase());
    if (have) have.setAttribute("aria-pressed", "true");
    else group.insertAdjacentHTML("beforeend", `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="true">${esc(v)}</button>`);
    f("newSignal").value = "";
    $("[data-sig-add]", body).hidden = true;
    $("[data-sig-new]", body).hidden = false;
    const names = signalNames(app.settings);
    if (!names.some((n) => n.toLowerCase() === v.toLowerCase())) saveRecords({ ...app.settings, signals: [...names, v] }).catch(() => {});
  }
  body.addEventListener("keydown", (e) => {
    if (e.target.name === "newSignal" && e.key === "Enter") {
      e.preventDefault();
      addSignal();
    }
  });
  f("instrument").addEventListener("change", () => {
    if (f("contract").value && !f("contract").value.toUpperCase().startsWith(f("instrument").value)) f("contract").value = "";
  });
  const prices = ["contracts", "entry", "exit", "stop"].map(f);
  prices.forEach((field, index) => {
    const next = prices[index + 1];
    field.enterKeyHint = next ? "next" : "done";
    field.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      if (next) { next.focus(); next.select(); }
      else field.blur();
    });
  });
  for (const input of body.querySelectorAll('[inputmode="decimal"],[inputmode="numeric"]')) {
    input.addEventListener("paste", e => {
      const text = e.clipboardData.getData("text").trim().replace(/^([+−-]?)\$/, "$1").replace("−", "-");
      if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text)) return;
      e.preventDefault();
      input.value = text.replaceAll(",", "");
      update();
    });
  }
  body.addEventListener("input", update);
  body.addEventListener("change", update);
  body.addEventListener("click", async (e) => {
    const step = e.target.closest("[data-step]");
    if (step && !hasLegs) {
      f("contracts").value = Math.max(1, (parseInt(f("contracts").value, 10) || 0) + Number(step.dataset.step));
      update();
    }
    if (e.target.closest("[data-new-acct]")) {
      const label = prompt("Account ID, as your platform shows it");
      if (label?.trim()) {
        const v = label.trim();
        setAccount($("[data-accpick]", body), v);
      }
    }
    if (e.target.closest("[data-toggle-pnl]")) {
      pnlMode = !pnlMode;
      $("[data-prices]", body).hidden = pnlMode;
      $("[data-prices2]", body).hidden = pnlMode;
      $("[data-pnlonly]", body).hidden = !pnlMode;
      e.target.closest("[data-toggle-pnl]").textContent = pnlMode ? "Use prices" : "Enter net amount";
      update();
    }
    if (e.target.closest("[data-sig-new]")) {
      e.target.closest("[data-sig-new]").hidden = true;
      $("[data-sig-add]", body).hidden = false;
      f("newSignal").focus();
    }
    if (e.target.closest("[data-sig-save]")) addSignal();
    if (e.target.closest("[data-add-loc]")) {
      const v = f("newLocation").value.trim();
      if (!v) return;
      const group = $('[data-chips="location"]', body);
      for (const c of group.querySelectorAll(".chip")) c.setAttribute("aria-pressed", "false");
      group.insertAdjacentHTML("beforeend", `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="true">${esc(v)}</button>`);
      f("newLocation").value = "";
      if (!locations.includes(v)) saveRecords({ ...app.settings, locations: [...locations, v] }).catch(() => {});
    }
    if (e.target.closest("[data-delete]")) {
      if (await confirmSheet("Delete this trade?", "It is removed from your journal everywhere it syncs.")) {
        await deleteTrade(t.id);
        sheet.close();
        toast("Trade deleted");
      }
    }
  });
  // A picture of a fill or a closed position: read on the phone, then the form opens again filled in.
  body.addEventListener("change", async (e) => {
    const input = e.target.closest("[data-scan]");
    const file = input?.files?.[0];
    if (!file) return;
    const bar = $("[data-scan-progress]", body);
    bar.hidden = false;
    const label = $("b", bar);
    try {
      const { readTradeFromImage } = await import("../ocr.js");
      const r = await readTradeFromImage(file, (m) => {
        if (m.status === "recognizing text") label.textContent = `Reading the screenshot, ${Math.round(m.progress * 100)}%`;
        else if (/load/i.test(m.status || "")) label.textContent = "Getting the reader ready (first time only)";
      });
      if (r.found < 2) {
        bar.hidden = true;
        input.value = "";
        return toast("I couldn't find a trade in that picture. Try a crop of the fill or the closed position.", true);
      }
      const keepAccount = chipValues(body, "acct")[0];
      sheet.close();
      setTimeout(() => openTradeSheet(null, { ...preset, account: keepAccount, backtest: segValue(body, "kind") === "bt", fill: { ...r, picture: URL.createObjectURL(file) } }), 60);
    } catch (err) {
      bar.hidden = true;
      input.value = "";
      toast("The screenshot reader didn't load. Check your connection and try again.", true);
    }
  });
  $("[data-paste-trade]", body)?.addEventListener("click", () => {
    if (sheet.open) openExecution(sheet, chipValues(body, "acct")[0]);
  });
  let sheet = null;
  if (fill) applyFill(body, fill);
  update();

  sheet = openSheet({
    title: t ? "Edit trade" : "New trade",
    body,
    onDone: async () => {
      const err = $("[data-error]", body);
      const ins = f("instrument").value;
      const dir = segValue(body, "dir");
      const c = calc();
      const problems = [];
      const contract = f("contract").value.trim().toUpperCase();
      function invalid(input, message) {
        input.closest("details")?.setAttribute("open", "");
        input.focus();
        err.textContent = message;
        err.hidden = false;
        input.closest(".field")?.after(err);
        err.scrollIntoView({block:"nearest"});
        return false;
      }
      const execution = t && recordedContract(t);
      if (execution && (ins !== t.instrument || contract !== execution))
        return invalid(f("contract"), "This execution was recorded as " + execution + ". Keep its symbol and expiry.");
      if (contract && (!contract.startsWith(ins) || !/^[FGHJKMNQUVXZ](?:\d{1,2}|\d{4})$/.test(contract.slice(ins.length))))
        return invalid(f("contract"), "Use the selected symbol, month code and year, e.g. MNQH7.");
      for (const input of pnlMode ? [f("netPnl"), f("contracts2")] : [...prices, f("target"), f("commission")]) {
        if (input.readOnly || !input.value || (t && input.value === String(t[input.name]))) continue;
        const n = Number(input.value);
        if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(input.value) || !Number.isFinite(n)) return invalid(input, "Enter a number.");
        if (input.name.startsWith("contracts") && (!Number.isInteger(n) || n < 1)) return invalid(input, "Enter a whole number above zero.");
      }
      if (!dir && !pnlMode) problems.push("Pick long or short.");
      if (c.net == null) problems.push(pnlMode ? "Enter the net P&L." : "Enter entry and exit prices.");
      if (problems.length) {
        err.textContent = problems.join(" ");
        err.hidden = false;
        return false;
      }
      const emoChips = [...new Set(chipValues(body, "emo"))];
      const planPick = segValue(body, "plan") || "";
      const trade = {
        ...(t || {}),
        id: t?.id || String(Date.now()),
        date: f("date").value || tradingToday(),
        entryTime: f("entryTime").value,
        exitTime: f("exitTime").value,
        instrument: ins, contract,
        account: chipValues(body, "acct")[0] || account,
        dir: dir || t?.dir || "",
        session: f("session").value || guessSession(f("date").value, f("entryTime").value),
        marketCondition: chipValues(body, "condition")[0] || "",
        contracts: String(c.contracts || (pnlMode ? f("contracts2").value : f("contracts").value) || ""),
        stop: pnlMode ? t?.stop || "" : f("stop").value,
        target: pnlMode ? t?.target || "" : f("target").value,
        entry: pnlMode ? t?.entry || "" : c.entry ? hasLegs ? String(c.entry) : f("entry").value : "",
        exit: pnlMode ? t?.exit || "" : c.exit ? hasLegs ? String(c.exit) : f("exit").value : "",
        rr: c.rr ? "1 : " + c.rr.toFixed(2) : pnlMode ? t?.rr || "" : "",
        ticksRisk: c.ticks ? c.ticks.toFixed(2) + " pts" : pnlMode ? t?.ticksRisk || "" : "",
        commission: pnlMode ? t?.commission || "" : f("commission").value,
        grossPnl: (c.gross ?? c.net).toFixed(2),
        netPnl: c.net.toFixed(2),
        outcome: outcomeOf(c.net),
        conf: segValue(body, "conf") || "",
        emo: f("emoText")?.value && !emoChips.length ? f("emoText").value : emoChips.join(" + "),
        strat: [...new Set(chipValues(body, "strat"))].join(" | "),
        signals: [...new Set(chipValues(body, "signal"))].join(" | "),
        mistake: chipValues(body, "mistake").join(" | "),
        thesis: f("thesis").value,
        lesson: f("lesson").value,
        notes: f("notes").value,
        ct: f("ct").value,
        chart: f("chart").value,
        location: chipValues(body, "location")[0] || "",
        excludeFromStats: f("excludeFromStats").checked ? "1" : "",
        gamble: planPick === "gamble" ? "1" : "",
        adherence: planPick === "gamble" ? "broke" : planPick,
        grade: segValue(body, "grade") || "",
        backtest: segValue(body, "kind") === "bt" ? "1" : "",
      };
      // Exact moments with this device's time zone, kept for a later trade replay.
      const timesChanged = !t || t.date !== trade.date || t.entryTime !== trade.entryTime || t.exitTime !== trade.exitTime;
      if (timesChanged || !t?.entryAt || !t?.exitAt) {
        trade.entryAt = stamp(trade.date, trade.entryTime);
        trade.exitAt = stamp(trade.date, trade.exitTime, trade.entryTime);
      }
      await saveTrade(trade, !t);
      if (!app.demo) try {
        localStorage.setItem("tj2_last", JSON.stringify({ account: trade.account, instrument: trade.instrument, contracts: trade.contracts, location: trade.location }));
      } catch {}
      sheet.addEventListener("close", () => document.dispatchEvent(new CustomEvent("trade-saved", { detail: trade.id })), { once:true });
      toast(t ? "Trade updated" : "Trade saved · " + usd(trade.netPnl));
    },
  });
  update();
  return sheet;
}
