import { barKey, fillWindow, readBars, chartFor } from "../candles.js";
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
  let key;
  tools.hidden = false;
  tools.innerHTML = `<summary>Trade candles</summary>
    <p class="form-note">${esc(facts.symbol)} · ${range}${trade.assumedZone ? " · Check times. Missing offsets use this device’s time zone." : ""}</p>
    <p class="form-note">Use one-minute bars for the exact contract. Include timestamp with UTC offset, open, high, low and close. Check your market data sharing rights before posting.</p>
    <details><summary>London Strategic Edge · local only</summary>
      <p class="form-note">On your computer run <code>python scripts/lse.py</code> from the Floe checkout. Enter your key only in its hidden terminal prompt. Save the exact MNQ or NQ expiry in Edit, then import the downloaded CSV. CME Globex access required. Keep these charts private.</p>
    </details>
    <label class="bar-end"><input type="checkbox"> Times mark the end of each minute</label>
    <label class="bar-end"><input type="checkbox" data-confirm> I verified the expiry for a CSV without a Contract column</label>
    <div class="row"><button type="button" class="link" data-pick>Import CSV</button>
    <button type="button" class="link" data-forget hidden>Remove chart</button></div>
    <input type="file" accept=".csv,text/csv" hidden>
    <details><summary>Get bars from LSEG Workspace</summary>
      <p class="form-note">Run this in Python with your configured LSEG Data Library session. Enter the contract RIC, then import the resulting CSV above.</p>
      <textarea aria-label="LSEG Python query" readonly rows="5">${esc(historyQuery(facts.symbol,times))}</textarea>
      <button type="button" class="link" data-copy>Copy query</button>
    </details>`;
  const file = tools.querySelector("[type=file]"), end = tools.querySelector("[type=checkbox]");
  const forget = tools.querySelector("[data-forget]");
  const copy = tools.querySelector("[data-copy]");
  copy.onclick = async () => {
    const field = tools.querySelector("textarea");
    try { await navigator.clipboard.writeText(field.value); copy.textContent = "Copied"; }
    catch { field.select(); }
  };
  tools.querySelector("[data-pick]").onclick = () => file.click();
  let changed = false;
  function show(chart) {
    facts.chart = chart;
    const layout = root.querySelector("[data-layout]");
    if (layout && chart && chart.source !== "LSE-CME") layout.value = "Chart";
    forget.hidden = !chart;
    hint.textContent = chart ? [chart.source === "LSE-CME" ? "Private · review only" : chart.source, chart.contract, chart.minutes + "m candles", "Entry and exit marked"].filter(Boolean).join(" · ") :
      "Import one-minute bars to show the actual trade.";
    preview();
  }
  end.onchange = () => {
    if (facts.chart) hint.textContent = "Import again to change the timestamp convention.";
  };
  file.onchange = async () => {
    const item = file.files[0];
    if (!item) return;
    file.value = "";
    changed = true;
    try {
      if (item.size > 12000000) throw Error("Choose a CSV under 12 MB.");
      const csv = await item.text();
      const data = readBars(csv, trade.instrument, end.checked);
      if (data.source === "LSE-CME" && end.checked) throw Error("Use minute starts for London Strategic Edge.");
      if (!data.contract && !tools.querySelector("[data-confirm]").checked)
        throw Error("Confirm this file matches the traded expiry before importing.");
      const chart = chartFor(trade, data);
      key = barKey(scope, trade, data.exact ? data.source : "manual:" + trade.id);
      show(chart);
      try {
        await library("save", key, { data, end: end.checked });
        await library("save", pointer, { selected: key });
      }
      catch { hint.textContent += " · Available this time only"; }
    } catch (err) {
      hint.textContent = err.message + (facts.chart ? " Previous chart retained." : "");
    }
  };
  forget.onclick = async () => {
    changed = true;
    show(null);
    try { await library("save", pointer, { selected: null }); }
    catch { hint.textContent = "Couldn’t remove saved candles from this browser."; }
  };
  library("get", pointer).then(async choice => {
    key = choice ? choice.selected : trade.contract && barKey(scope, trade, "LSE-CME");
    if (!key) return;
    const item = await library("get", key);
    if (!changed && item && root.isConnected) {
      end.checked = item.end;
      show(chartFor(trade, item.data));
    }
  }).catch(() => {});
}
