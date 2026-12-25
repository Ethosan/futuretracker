// Log or edit a trade. Fast path: account, instrument, side, size, entry and exit. Everything else is optional.
import { INSTRUMENTS, SESSIONS, STRATEGIES, MISTAKES } from "../../constants.js";
import { computeTrade, outcomeOf } from "../../trade.js";
import { isoDate, splitList } from "../../format.js";
import { app, saveTrade, deleteTrade, saveRecords } from "../store.js";
import { ACTIVE, accountName, STATUS } from "../model.js";
import { isGamble } from "../analytics.js";
import { openSheet, esc, chips, chipValues, bindChips, seg, segValue, bindSeg, usd, cls, toast, confirmSheet, $ } from "../ui.js";

const CONDITIONS = ["Trending", "Ranging", "Choppy", "Volatile", "News"];
export const EMOTIONS = ["Calm", "Focused", "Confident", "Patient", "FOMO", "Revenge", "Fearful", "Anxious", "Greedy", "Impatient", "Frustrated", "Overconfident", "Hesitant", "Tired", "Bored"];

// The session from the entry time on this device, read in New York time.
export function guessSession(date, time) {
  if (!date || !time) return "";
  const local = new Date(`${date}T${time}`);
  if (isNaN(local)) return "";
  const ny = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(local));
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
  const d = new Date(`${date}T${time.length === 5 ? time + ":00" : time}`);
  if (isNaN(d)) return "";
  if (after && time < after) d.setDate(d.getDate() + 1);
  const off = -d.getTimezoneOffset();
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  const local = new Date(d.getTime() + off * 60000).toISOString().slice(0, 19);
  return local + (off >= 0 ? "+" : "-") + pad(off / 60) + ":" + pad(off % 60);
}

export function openTradeSheet(existing = null, preset = {}) {
  const t = existing ? { ...existing } : null;
  let recent = {};
  try {
    recent = JSON.parse(localStorage.getItem("tj2_last") || "{}");
  } catch {}
  const tradable = app.accounts.filter((a) => ACTIVE.has(a.status) || a.label === t?.account);
  const account = t?.account ?? preset.account ?? (tradable.some((a) => a.label === recent.account) ? recent.account : tradable[0]?.label || "Live");
  const instrument = t?.instrument || recent.instrument || "MNQ";
  const hasLegs = !!(t?.legs && ((t.legs.entry?.length || 0) > 1 || (t.legs.exit?.length || 0) > 1));
  const pnlOnly = t ? !t.entry || !t.exit : false;
  const locations = app.settings.locations || [];
  const loc = t ? t.location || "" : app.settings.defaultLocation || recent.location || "";
  const strats = splitList(t?.strat);
  const mistakes = splitList(t?.mistake).filter((m) => m !== "None");
  const allStrats = [...new Set([...STRATEGIES, ...strats])];
  const accOptions = [
    ...tradable.map((a) => ({ v: a.label, l: accountName(a) + (a.status !== "live" ? " · " + STATUS[a.status].short : "") })),
  ];
  if (!accOptions.some((o) => o.v === account)) accOptions.unshift({ v: account, l: account });

  const body = document.createElement("form");
  body.noValidate = true;
  body.innerHTML = `
    <div class="pnl-preview"><div class="v num" data-pnl>$0.00</div><div class="s" data-pnl-sub>Enter entry and exit</div></div>
    <div class="form-group">
      <div class="field"><label for="tf-account">Account</label><select id="tf-account" name="account">${accOptions
        .map((o) => `<option value="${esc(o.v)}" ${o.v === account ? "selected" : ""}>${esc(o.l)}</option>`)
        .join("")}<option value="__new">New account label…</option></select></div>
      <div class="field"><label for="tf-date">Date</label><input id="tf-date" name="date" type="date" value="${esc(t?.date || preset.date || isoDate())}"></div>
    </div>
    <div style="margin-top:12px">${seg("instrument", [...new Set([...INSTRUMENTS, instrument])].map((i) => ({ v: i, l: i })), instrument)}</div>
    <div style="margin-top:8px">${seg("dir", [{ v: "Long", l: "Long" }, { v: "Short", l: "Short" }], t?.dir || "")}</div>
    <div class="form-group" data-prices ${pnlOnly ? "hidden" : ""}>
      <div class="field"><label for="tf-qty">Contracts</label><input id="tf-qty" name="contracts" inputmode="numeric" value="${esc(t?.contracts || recent.contracts || 1)}" ${hasLegs ? "readonly" : ""}></div>
      <div class="field"><label for="tf-entry">Entry</label><input id="tf-entry" name="entry" inputmode="decimal" placeholder="Price" value="${esc(t?.entry || "")}" ${hasLegs ? "readonly" : ""}></div>
      <div class="field"><label for="tf-exit">Exit</label><input id="tf-exit" name="exit" inputmode="decimal" placeholder="Price" value="${esc(t?.exit || "")}" ${hasLegs ? "readonly" : ""}></div>
      <div class="field"><label for="tf-stop">Stop</label><input id="tf-stop" name="stop" inputmode="decimal" placeholder="Optional" value="${esc(t?.stop || "")}"></div>
      <div class="field"><label for="tf-target">Target</label><input id="tf-target" name="target" inputmode="decimal" placeholder="Optional" value="${esc(t?.target || "")}"></div>
      <div class="field"><label for="tf-fees">Fees</label><input id="tf-fees" name="commission" inputmode="decimal" placeholder="0" value="${esc(t?.commission || "")}"></div>
    </div>
    ${hasLegs ? `<p class="form-note">This trade has several fills. Prices stay as they are here; split fills can be edited in the classic view.</p>` : ""}
    <div class="form-group" data-pnlonly ${pnlOnly ? "" : "hidden"}>
      <div class="field"><label for="tf-pnl">Net P&amp;L</label><input id="tf-pnl" name="netPnl" inputmode="decimal" placeholder="e.g. -125" value="${esc(pnlOnly && t ? t.netPnl : "")}"></div>
      <div class="field"><label for="tf-qty2">Contracts</label><input id="tf-qty2" name="contracts2" inputmode="numeric" value="${esc(t?.contracts || "")}"></div>
    </div>
    <p class="form-note"><button type="button" class="link" data-toggle-pnl>${pnlOnly ? "Use entry and exit prices" : "I only know the P&amp;L"}</button></p>
    <div class="form-group">
      <div class="field"><label for="tf-in">Entry time</label><input id="tf-in" name="entryTime" type="time" value="${esc(t?.entryTime || (t ? "" : nowTime()))}"></div>
      <div class="field"><label for="tf-out">Exit time</label><input id="tf-out" name="exitTime" type="time" value="${esc(t?.exitTime || "")}"></div>
      <div class="field"><label for="tf-session">Session</label><select id="tf-session" name="session"><option value="">Auto</option>${SESSIONS.map(
        (s) => `<option ${t?.session === s ? "selected" : ""}>${s}</option>`,
      ).join("")}</select></div>
    </div>
    <div class="form-group">
      <div class="field"><label for="tf-gamble">Gamble</label><span class="small muted grow">Off plan, a punt</span><input id="tf-gamble" name="gamble" type="checkbox" class="toggle" ${isGamble(t || {}) ? "checked" : ""}></div>
    </div>
    <div class="group-label">Did you follow your plan?</div>
    ${seg("adherence", [{ v: "followed", l: "Followed" }, { v: "broke", l: "Broke it" }], t?.adherence || "", { optional: true })}
    <div class="group-label">Grade the execution</div>
    ${seg("grade", ["A", "B", "C", "D"].map((g) => ({ v: g, l: g })), t?.grade || "", { optional: true })}
    <div class="group-label">Location</div>
    ${chips("location", [...new Set([...locations, ...(loc && !locations.includes(loc) ? [loc] : [])])], loc ? [loc] : [])}
    <div class="row" style="margin:6px 2px 0"><input name="newLocation" class="text-input grow" placeholder="Add a place"><button type="button" class="btn small" data-add-loc>Add</button></div>
    <div class="group-label">Conditions</div>
    ${chips("condition", [...new Set([...CONDITIONS, ...(t?.marketCondition ? [t.marketCondition] : [])])], t?.marketCondition ? [t.marketCondition] : [])}
    <div class="group-label">Confidence</div>
    ${seg("conf", [1, 2, 3, 4, 5].map((n) => ({ v: String(n), l: String(n) })), t?.conf ? String(t.conf) : "", { optional: true })}
    <div class="group-label">How you felt</div>
    ${chips("emo", EMOTIONS, EMOTIONS.filter((e) => (t?.emo || "").toLowerCase().includes(e.toLowerCase())), { multi: true })}
    <div class="group-label">Setup</div>
    ${chips("strat", allStrats, strats, { multi: true })}
    <div class="group-label">Mistakes</div>
    ${chips("mistake", MISTAKES.filter((m) => m !== "None"), mistakes, { multi: true })}
    <div class="form-group">
      <div class="field stack"><label for="tf-thesis">Why you took it</label><textarea id="tf-thesis" name="thesis" rows="2">${esc(t?.thesis || "")}</textarea></div>
      <div class="field stack"><label for="tf-lesson">Lesson</label><textarea id="tf-lesson" name="lesson" rows="2">${esc(t?.lesson || "")}</textarea></div>
      <div class="field stack"><label for="tf-notes">Notes</label><textarea id="tf-notes" name="notes" rows="2">${esc(t?.notes || "")}</textarea></div>
      <div class="field"><label for="tf-ct">Copy trader</label><input id="tf-ct" name="ct" placeholder="None" value="${esc(t?.ct || "")}"></div>
      <div class="field"><label for="tf-chart">Chart link</label><input id="tf-chart" name="chart" type="url" placeholder="https://" value="${esc(t?.chart || "")}"></div>
      ${t?.emo && !EMOTIONS.some((e) => t.emo.toLowerCase() === e.toLowerCase()) ? `<div class="field"><label for="tf-emo">Feeling note</label><input id="tf-emo" name="emoText" value="${esc(t.emo)}"></div>` : ""}
    </div>
    <p class="form-error" data-error hidden></p>
    ${t ? `<button type="button" class="btn block danger" style="margin-top:20px" data-delete>Delete trade</button>` : ""}
  `;
  bindChips(body);
  bindSeg(body, () => update());
  const f = (n) => body.elements[n];
  let pnlMode = pnlOnly;

  function calc() {
    const ins = segValue(body, "instrument");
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
    const c = calc();
    const el = $("[data-pnl]", body);
    el.textContent = c.net == null ? "$0.00" : usd(c.net);
    el.className = "v num " + cls(c.net);
    const sub = [];
    if (c.r != null && isFinite(c.r)) sub.push((c.r >= 0 ? "+" : "") + c.r.toFixed(2) + "R");
    if (c.maxRisk) sub.push("Risk " + usd(c.maxRisk, { sign: false }));
    if (!pnlMode && !segValue(body, "dir")) sub.push("Pick long or short");
    $("[data-pnl-sub]", body).textContent = sub.join(" · ") || (pnlMode ? "Net result after fees" : "Enter entry and exit");
    if (!f("session").value) f("session").options[0].textContent = "Auto · " + (guessSession(f("date").value, f("entryTime").value) || "—");
  }
  body.addEventListener("input", update);
  body.addEventListener("change", (e) => {
    if (e.target.name === "account" && e.target.value === "__new") {
      const label = prompt("Account label, as it appears on your platform (e.g. a TradeSystem account ID)");
      if (label?.trim()) {
        const o = new Option(label.trim(), label.trim(), true, true);
        e.target.add(o, 0);
        e.target.value = label.trim();
      } else e.target.value = account;
    }
    update();
  });
  body.addEventListener("click", async (e) => {
    if (e.target.closest("[data-toggle-pnl]")) {
      pnlMode = !pnlMode;
      $("[data-prices]", body).hidden = pnlMode;
      $("[data-pnlonly]", body).hidden = !pnlMode;
      e.target.closest("[data-toggle-pnl]").textContent = pnlMode ? "Use entry and exit prices" : "I only know the P&L";
      update();
    }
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
  update();

  const sheet = openSheet({
    title: t ? "Edit trade" : "New trade",
    body,
    onDone: async () => {
      const err = $("[data-error]", body);
      const ins = segValue(body, "instrument");
      const dir = segValue(body, "dir");
      const c = calc();
      const problems = [];
      if (!dir && !pnlMode) problems.push("Pick long or short.");
      if (c.net == null) problems.push(pnlMode ? "Enter the net P&L." : "Enter entry and exit prices.");
      if (problems.length) {
        err.textContent = problems.join(" ");
        err.hidden = false;
        return false;
      }
      const emoChips = chipValues(body, "emo");
      const trade = {
        ...(t || {}),
        id: t?.id || String(Date.now()),
        date: f("date").value || isoDate(),
        entryTime: f("entryTime").value,
        exitTime: f("exitTime").value,
        instrument: ins,
        account: f("account").value,
        dir: dir || t?.dir || "",
        session: f("session").value || guessSession(f("date").value, f("entryTime").value),
        marketCondition: chipValues(body, "condition")[0] || "",
        contracts: String(c.contracts || (pnlMode ? f("contracts2").value : f("contracts").value) || ""),
        stop: pnlMode ? t?.stop || "" : f("stop").value,
        target: pnlMode ? t?.target || "" : f("target").value,
        entry: pnlMode ? t?.entry || "" : c.entry ? +c.entry.toFixed(4) + "" : "",
        exit: pnlMode ? t?.exit || "" : c.exit ? +c.exit.toFixed(4) + "" : "",
        rr: c.rr ? "1 : " + c.rr.toFixed(2) : pnlMode ? t?.rr || "" : "",
        ticksRisk: c.ticks ? c.ticks.toFixed(2) + " pts" : pnlMode ? t?.ticksRisk || "" : "",
        commission: pnlMode ? t?.commission || "" : f("commission").value,
        grossPnl: (c.gross ?? c.net).toFixed(2),
        netPnl: c.net.toFixed(2),
        outcome: outcomeOf(c.net),
        conf: segValue(body, "conf") || "",
        emo: f("emoText")?.value && !emoChips.length ? f("emoText").value : emoChips.join(" + "),
        strat: chipValues(body, "strat").join(" | "),
        mistake: chipValues(body, "mistake").join(" | "),
        thesis: f("thesis").value,
        lesson: f("lesson").value,
        notes: f("notes").value,
        ct: f("ct").value,
        chart: f("chart").value,
        location: chipValues(body, "location")[0] || "",
        gamble: f("gamble").checked ? "1" : "",
        adherence: segValue(body, "adherence") || "",
        grade: segValue(body, "grade") || "",
      };
      // Exact moments with this device's time zone, kept for a later trade replay.
      const timesChanged = !t || t.date !== trade.date || t.entryTime !== trade.entryTime || t.exitTime !== trade.exitTime;
      if (timesChanged || !t?.entryAt) {
        trade.entryAt = stamp(trade.date, trade.entryTime);
        trade.exitAt = stamp(trade.date, trade.exitTime, trade.entryTime);
      }
      await saveTrade(trade, !t);
      try {
        localStorage.setItem("tj2_last", JSON.stringify({ account: trade.account, instrument: trade.instrument, contracts: trade.contracts, location: trade.location }));
      } catch {}
      toast(t ? "Trade updated" : "Trade saved · " + usd(trade.netPnl));
    },
  });
  return sheet;
}
