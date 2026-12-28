import { inspectBars, platformBars } from "../bar-files.js";
import { barKey, fillWindow, chartFor } from "../candles.js";
import { esc } from "../ui.js";
import { library } from "../card-media.js";

// Generate a local Workspace query. No account details or credentials go to Floe.
export function historyQuery(symbol, times) {
  const iso = t => new Date(t).toISOString().replace(".000Z","Z");
  return `import lseg.data as ld
import pandas as pd
ric = input("Exact traded contract RIC: ").strip()
fields = ["OPEN_PRC", "HIGH_1", "LOW_1", "TRDPRC_1"]
ld.open_session()
try:
    data = ld.get_history(universe=ric, fields=fields, interval="1min",
                          start="${iso(times[0]-600000)}", end="${iso(times[1]+660000)}")
    bars = data[fields].dropna().copy()
    if bars.empty:
        raise ValueError("No traded prices for this contract and time range")
    bars.index = pd.to_datetime(bars.index, utc=True)
    bars["Symbol"] = ${JSON.stringify(symbol)}
    bars["RIC"] = ric
    bars.to_csv("floe-bars.csv", index_label="Timestamp")
finally:
    ld.close_session()`;
}

export function attachChart(root, trade, facts, scope, preview) {
  const times = fillWindow(trade);
  const hint = root.querySelector("[data-chart-note]");
  const tools = root.querySelector("[data-bars]");
  if (!times || facts.entry == null || facts.exit == null) {
    hint.textContent = "For candles, save entry and exit prices and both times in Edit.";
    return;
  }
  const range = times.map(t => new Date(t).toISOString().slice(0,16).replace("T"," ")).join(" → ") + " UTC";
  const pointer = barKey(scope, trade, "selected:" + trade.id);
  const session = trade.contract && barKey(scope, trade, "session-source");
  let key;
  tools.hidden = false;
  tools.innerHTML = `<summary>${root.querySelector("[data-review-chart]") ? "Candles and replay" : "Trade candles"}</summary>
    <p class="form-note">${esc(trade.contract || facts.symbol)} · ${range}${trade.assumedZone ? " · Check times. Missing offsets use this device’s time zone." : ""}</p>
    <p class="form-note">Use one-minute chart bars for the traded expiry. A trade report alone has no market candles. Check sharing rights before posting.</p>
    <p class="form-note">Name the source and include the exact contract to reuse candles for other trades on this account and trading day.</p>
    <div class="row"><button type="button" class="link" data-pick>Choose chart file</button>
      <button type="button" class="link" data-forget hidden>Remove chart</button></div>
    <button type="button" class="link" data-follow hidden>Follow an updating file</button>
    <p class="form-note" data-follow-note hidden>Checks the chosen file every minute while this review is open. Your platform must update the file. Only completed minutes are used.</p>
    <input type="file" accept=".csv,.tsv,.txt,.json,text/csv,application/json" hidden>
    <p class="form-note">CSV, TSV, NinjaTrader minute TXT or chart JSON. Files stay on this device.</p>
    <div class="bar-fields" hidden>
      <label>Data source<input data-platform maxlength="40" placeholder="Platform or provider"></label>
      <label>Times without a zone<select data-offset><option value="">Choose offset</option><option value="Z">UTC</option>${Array.from({length:105},(_,i)=>i*15-720).filter(n=>n).map(n=>{
        const value = (n<0?"-":"+") + String(Math.floor(Math.abs(n)/60)).padStart(2,"0")+":"+String(Math.abs(n)%60).padStart(2,"0");
        return `<option value="${value}">UTC${value}</option>`;
      }).join("")}</select></label>
      <label class="bar-end"><input type="checkbox" data-end> Times mark minute ends</label>
      <details data-columns><summary>Match columns</summary><div class="bar-map"></div></details>
      <label class="bar-end"><input type="checkbox" data-confirm> I verified the expiry and one-minute interval</label>
      <button type="button" class="btn" data-import-bars>Use chart</button>
    </div>
    <p class="form-note" data-file-note role="alert"></p>
    <details><summary>Which file should I use?</summary>
      <p class="form-note">Tradovate · Save a single chart’s JSON bars from an authorized feed. Do not include credentials or account reports.</p>
      <p class="form-note">TradingView · Export a one-minute chart for the exact expiry with Unix or ISO time. NinjaTrader · Export minute data in UTC with end stamps.</p>
      <p class="form-note">Databento · Export OHLCV-1m CSV with ts_event, decimal prices and the exact raw symbol. Check your data license before sharing.</p>
      <p class="form-note">Other platforms · Choose a file with column names. Use ISO dates or US month/day/year, 24-hour time and decimal points. For local times, choose the offset for that date. Split files at daylight saving changes.</p>
    </details>
    <details><summary>Databento · history or live</summary>
      <p class="form-note">With the official Python client installed, run <code>python scripts/floe_databento.py</code> from the Floe checkout. History shows an estimate before downloading. Live needs an existing CME subscription. Keep the terminal open and follow the CSV from trade review on a supported desktop browser. Stop with Ctrl+C.</p>
      <p class="form-note">The file stays on your computer. Databento charts are for private review. Never paste credentials into Floe.</p>
    </details>
    <details><summary>London Strategic Edge · local only</summary>
      <p class="form-note">On your computer run <code>python scripts/lse.py</code> from the Floe checkout. Enter your key only in its hidden terminal prompt. Save the exact MNQ or NQ expiry in Edit, then import the downloaded CSV. CME Globex access required. Keep these charts private.</p>
    </details>
    <details><summary>Get bars from LSEG Workspace</summary>
      <p class="form-note">Run this in Python with your configured LSEG Data Library session. Enter the contract RIC, then import the resulting CSV above.</p>
      <textarea aria-label="LSEG Python query" readonly rows="5">${esc(historyQuery(trade.instrument,times))}</textarea>
      <button type="button" class="link" data-copy>Copy query</button>
    </details>`;
  const file = tools.querySelector("[type=file]"), end = tools.querySelector("[data-end]");
  const forget = tools.querySelector("[data-forget]");
  const copy = tools.querySelector("[data-copy]");
  copy.onclick = async () => {
    const field = tools.querySelector("textarea");
    try { await navigator.clipboard.writeText(field.value); copy.textContent = "Copied"; }
    catch { field.select(); }
  };
  tools.querySelector("[data-pick]").onclick = () => file.click();
  let changed = false;
  function show(chart, data) {
    facts.chart = chart;
    const layout = root.querySelector("[data-layout]");
    if (layout && chart && !["LSE-CME","Databento"].includes(chart.source)) layout.value = "Chart";
    forget.hidden = !chart;
    hint.textContent = chart ? [["LSE-CME","Databento"].includes(chart.source) ? chart.source + " · Private review only" : chart.source, chart.contract, chart.minutes + "m candles", "Entry and exit marked"].filter(Boolean).join(" · ") :
      "Import one-minute bars to show the actual trade.";
    preview(data);
  }
  end.onchange = () => {
    if (facts.chart) hint.textContent = "Import again to change the timestamp convention.";
  };
  const fields = tools.querySelector(".bar-fields");
  const note = tools.querySelector("[data-file-note]");
  const platform = tools.querySelector("[data-platform]");
  const offset = tools.querySelector("[data-offset]");
  const confirm = tools.querySelector("[data-confirm]");
  const follow = tools.querySelector("[data-follow]");
  const canFollow = typeof window.showOpenFilePicker === "function" && !root.classList.contains("card-studio");
  follow.hidden = tools.querySelector("[data-follow-note]").hidden = !canFollow;
  let pending, handle, timer, generation = 0;
  function stop() {
    generation++;
    clearInterval(timer);
    handle = null;
    follow.textContent = "Follow an updating file";
  }
  root.addEventListener("close", stop, { once:true });
  follow.onclick = async () => {
    if (handle) {
      stop();
      fields.hidden = true;
      note.textContent = "Updates stopped.";
      return;
    }
    try {
      const [picked] = await window.showOpenFilePicker({ multiple:false });
      await prepare(await picked.getFile(), picked);
    } catch (err) { if (err.name !== "AbortError") note.textContent = "Cannot read that file. Choose a chart file manually."; }
  };
  file.onchange = () => {
    const item = file.files[0];
    if (item) prepare(item);
    file.value = "";
  };
  async function prepare(item, picked) {
    stop();
    changed = true;
    const current = generation;
    handle = picked;
    if (handle) follow.textContent = "Stop file updates";
    fields.hidden = true;
    note.textContent = "";
    try {
      if (item.size > 12000000) throw Error("Choose a file under 12 MB.");
      const text = await item.text();
      if (generation !== current) return;
      pending = inspectBars(text);
      platform.value = pending.map.source >= 0 ? pending.body[0][pending.map.source] : pending.platform;
      platform.disabled = pending.map.source >= 0 || pending.platform === "Databento";
      confirm.checked = false;
      end.checked = end.disabled = pending.ninja;
      const sample = pending.body[0][pending.map.timestamp]?.trim() || "";
      const explicit = /(?:Z|[+-]\d\d:?\d\d)$/i.test(sample) || /^\d{10,19}$/.test(sample);
      offset.parentElement.hidden = explicit || pending.utc;
      offset.value = pending.utc ? "Z" : "";
      offset.disabled = pending.utc;
      const labels = { timestamp:"Time", date:"Separate date", open:"Open", high:"High", low:"Low", close:"Close" };
      tools.querySelector(".bar-map").innerHTML = Object.entries(labels).map(([k,label]) =>
        `<label>${label}<select data-map="${k}"><option value="-1">None</option>${pending.header.map((v,i)=>
          `<option value="${i}" ${pending.map[k] === i ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`).join("");
      confirm.parentElement.hidden = pending.map.contract >= 0 || pending.map.ric >= 0;
      if (pending.platform === "Databento") end.disabled = true;
      tools.querySelector("[data-columns]").open = Object.keys(labels).some(k => k !== "date" && pending.map[k] < 0);
      fields.hidden = false;
      note.textContent = pending.body.length + " rows · Check the source, time stamps and expiry.";
    } catch (err) { stop(); note.textContent = err.message; }
  };
  const use = tools.querySelector("[data-import-bars]");
  use.onclick = async () => {
    changed = true;
    const current = generation;
    for (const field of tools.querySelectorAll("[data-map]")) pending.map[field.dataset.map] = Number(field.value);
    const options = { offset:offset.value, platform:platform.value, end:end.checked, confirmed:confirm.checked };
    const header = JSON.stringify(pending.header), map = { ...pending.map };
    let source, busy = false;
    async function refresh(initial) {
      if (busy || current !== generation || !root.open) return;
      busy = true;
      use.disabled = true;
      try {
        let next = pending;
        if (!initial) {
          const item = await handle.getFile();
          if (item.size > 12000000) throw Error("Choose a file under 12 MB.");
          next = inspectBars(await item.text());
          if (current !== generation) return;
          if (header !== JSON.stringify(next.header)) throw Error("Columns changed. Choose the file again.");
          next.map = map;
        }
        const data = platformBars(next, trade, options);
        if (source && source !== data.source) throw Error("Source changed. Choose the file again.");
        if (handle && (!data.exact || !trade.contract)) throw Error("Following requires a matching exact symbol or Contract column.");
        source = data.source;
        const shared = session && data.exact && !["CSV","JSON"].includes(data.source);
        key = barKey(scope, trade, shared ? "feed:" + data.source : "manual:" + trade.id);
        if (shared) {
          const previous = await library("get", key).catch(() => null);
          if (current !== generation) return;
          if (previous?.data?.source === data.source && previous.data.contract === data.contract && previous.end === options.end) {
            for (const [t,bar] of previous.data.byTime) if (!data.byTime.has(t)) data.byTime.set(t,bar);
          }
        }
        const now = Date.now();
        for (const time of data.byTime.keys()) if (time + 60000 > now) data.byTime.delete(time);
        show(chartFor(trade, data), data);
        if (initial && root.querySelector("[data-review-chart]") && !handle) tools.open=false;
        fields.hidden = true;
        pending = null;
        note.textContent = (handle ? "Following file · " : "") + data.byTime.size + " minutes · Latest " +
          new Date([...data.byTime.keys()].reduce((a,b)=>Math.max(a,b))).toISOString().slice(0,16).replace("T"," ") + " UTC";
        try {
          await library("save", key, { data, end:options.end });
          if (current === generation) await library("save", pointer, { selected:key });
          if (shared && current === generation) await library("save", session, { selected:key });
        } catch { hint.textContent += " · Available this time only"; }
      } catch (err) {
        note.textContent = err.message + (facts.chart ? " Previous chart retained." : "");
        if (!initial && err.name === "NotAllowedError") stop();
        if (initial && handle && source && /^Missing (entry|exit) minute/.test(err.message)) {
          pending = null;
          fields.hidden = true;
          note.textContent += " Checking again in one minute.";
        }
      } finally {
        busy = false;
        use.disabled = false;
      }
    }
    await refresh(true);
    if (current === generation && handle && !pending) timer = setInterval(() => refresh(false), 60000);
  };
  forget.onclick = async () => {
    stop();
    changed = true;
    note.textContent = "";
    fields.hidden = true;
    pending = null;
    show(null);
    try { await library("save", pointer, { selected: null }); }
    catch { hint.textContent = "Couldn’t remove saved candles from this browser."; }
  };
  library("get", pointer).then(async choice => {
    const recent = !choice && session && await library("get",session);
    key = choice ? choice.selected : recent?.selected || (trade.contract && barKey(scope, trade, "LSE-CME"));
    if (!key) return;
    const item = await library("get", key);
    if (!changed && item && root.isConnected) {
      end.checked = item.end;
      try {
        const now = Date.now();
        for (const time of item.data.byTime.keys()) if (time + 60000 > now) item.data.byTime.delete(time);
        show(chartFor(trade, item.data), item.data);
        if (recent?.selected) hint.textContent = "Loaded from this session · " + hint.textContent;
      } catch (error) {
        hint.textContent = "Saved candles unavailable. " + error.message;
      }
    }
  }).catch(() => {
    if (!changed && root.isConnected) hint.textContent = "Saved charts are unavailable. Choose a file to review this trade.";
  });
}
