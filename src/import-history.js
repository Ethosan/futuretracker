import { pastedTrades } from "./closed-trades.js";
import { normalizeTrade } from "./trade.js";
import { tradingDayOf, isoLocal } from "./app/market.js";

// Past trades are read on this device's calendar. Keep each exit's exact moment and file it under its
// futures trading day (6 PM to 5 PM New York), the same as trades the extension sends now.
export function onTradingDay(trade) {
  const t = { ...trade };
  if (!t.date || !t.exitTime) return t;
  if (!t.exitAt) t.exitAt = isoLocal(new Date(`${t.date}T${t.exitTime.length === 5 ? t.exitTime + ":00" : t.exitTime}`));
  t.date = tradingDayOf(t.date, t.exitTime);
  return t;
}

export function historyPreview(
  sources,
  account,
  from,
  to,
  saved,
  observed = Date.now(),
) {
  if (from && to && from > to)
    throw Error("Choose an end date on or after the start date.");
  const known = new Set(saved.map((trade) => trade.id));
  const rows = new Map();
  let skipped = 0,
    outside = 0,
    duplicates = 0;
  for (const source of sources) {
    let parsed;
    try {
      parsed = pastedTrades(source.text, account, observed, source.csv);
    } catch (error) {
      throw Error(source.name + " · " + error.message);
    }
    skipped += parsed.skipped;
    for (const item of parsed.items) {
      const trade = onTradingDay(item.trade);
      if ((from && trade.date < from) || (to && trade.date > to)) {
        outside++;
        continue;
      }
      if (known.has(trade.id) || rows.has(trade.id)) {
        duplicates++;
        continue;
      }
      rows.set(trade.id, trade);
    }
  }
  const trades = [...rows.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const pnl = trades.reduce((sum, trade) => sum + trade.netPnl, 0);
  return { trades, pnl, duplicates, skipped, outside };
}

// Called under the same exclusive lock used by extension delivery.
export async function writeHistory(store, trades, active, progress) {
  const existing = new Set((await store.loadTrades()).map((trade) => trade.id));
  if (store.stale)
    throw Error("Reconnect to verify existing trades before importing.");
  const fresh = trades.filter((trade) => !existing.has(trade.id));
  const total = fresh.length;
  const batchSize = ["local", "google"].includes(store.kind) ? 100 : 1;
  let saved = 0,
    queued = 0;
  for (let i = 0; i < total; i += batchSize) {
    if (!active()) break;
    const batch = fresh.slice(i, i + batchSize);
    const result =
      batchSize === 1
        ? await store.append(batch[0])
        : await store.appendMany(batch);
    const pending = result?.status === "queued";
    saved += batch.length;
    if (pending) queued += batch.length;
    progress({ batch, pending, saved, total });
    if (saved < total) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { saved, queued, total, duplicates: trades.length - total };
}

export function setupHistory({
  $,
  state,
  enabled,
  getStore,
  render,
  toast,
  prepare = (trades) => trades,
  hideMoney = () => false,
}) {
  const field = (name) => $("ts-" + name);
  const button = field("import"),
    preview = field("preview"),
    result = field("result"),
    bar = field("progress"),
    cancel = field("cancel"),
    files = field("files");
  const controls = [
    ...$("source-ts").querySelectorAll("input,textarea,button"),
  ].filter((node) => node !== button && node !== cancel);
  let sources = [],
    plan,
    busy = false,
    stop = false;
  function lock(value) {
    busy = value;
    for (const control of controls) control.disabled = value;
    button.disabled = value || !plan?.trades.length;
  }
  function update() {
    if (busy) return;
    const from = field("from").value,
      to = field("to").value;
    const account = field("name").value.trim(),
      text = field("rows").value.trim();
    const input = [...sources];
    if (text) input.push({ name: "Pasted rows", text });
    field("clear").hidden = !sources.length;
    field("files-info").textContent = sources
      .map((file) => file.name)
      .join(", ");
    field("reset").hidden = !from && !to;
    preview.textContent = "";
    plan = null;
    button.disabled = true;
    button.textContent =
      from || to ? "Import selected dates" : "Import all historical trades";
    if (!input.length) return;
    if (!account) {
      preview.textContent = "Enter the account ID to preview these trades.";
      return;
    }
    try {
      plan = historyPreview(input, account, from, to, state.trades);
      const { trades, pnl, duplicates, skipped, outside } = plan;
      const amount = pnl.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
      });
      const first = trades[0]?.date,
        last = trades.at(-1)?.date;
      preview.textContent = [
        trades.length +
          " new" +
          (hideMoney() ? "" : " · " + amount + " net P&L"),
        first === last ? first : first + " — " + last,
        [
          duplicates &&
            duplicates + (duplicates === 1 ? " duplicate" : " duplicates"),
          skipped && skipped + " unsupported",
          outside && outside + " outside dates",
        ]
          .filter(Boolean)
          .join(" · "),
      ]
        .filter(Boolean)
        .join("\n");
      button.disabled = !trades.length;
    } catch (error) {
      preview.textContent = error.message;
    }
  }
  function changed() {
    result.textContent = "";
    bar.hidden = true;
    update();
  }
  for (const id of ["name", "rows", "from", "to"]) field(id).oninput = changed;
  field("reset").onclick = () => {
    field("from").value = field("to").value = "";
    changed();
  };
  field("clear").onclick = () => {
    sources = [];
    changed();
  };
  field("open").onclick = () => files.click();
  files.onchange = async () => {
    const picked = [...files.files];
    files.value = "";
    if (!picked.length) return;
    lock(true);
    try {
      const next = [];
      for (const file of picked) {
        result.textContent =
          "Reading " + (next.length + 1) + " of " + picked.length;
        next.push({
          name: file.name,
          text: (await file.text()).trim(),
          csv: /\.csv$/i.test(file.name),
        });
      }
      sources.push(...next);
      result.textContent = "";
    } catch {
      result.textContent = "Could not read these files. Select them again.";
    } finally {
      lock(false);
      update();
    }
  };
  cancel.onclick = () => {
    stop = true;
    cancel.disabled = true;
  };
  button.onclick = async () => {
    if (busy || !plan?.trades.length) return;
    if (!enabled()) return toast("Wait for the journal to load.", true);
    const store = getStore(),
      snapshot = plan;
    stop = false;
    lock(true);
    cancel.disabled = false;
    cancel.hidden = bar.hidden = false;
    bar.max = snapshot.trades.length;
    bar.value = 0;
    result.textContent = "Checking the journal for duplicates…";
    cancel.scrollIntoView({ block: "nearest" });
    try {
      const outcome = await navigator.locks.request(
        "floe-import",
        async () =>
          writeHistory(
            store,
            await prepare(snapshot.trades),
            () => !stop && store === getStore(),
            ({ batch, pending, saved, total }) => {
              if (store !== getStore()) return;
              for (const trade of batch)
                state.trades.push({ ...normalizeTrade(trade), pending });
              bar.max = total;
              bar.value = saved;
              result.textContent = saved + " of " + total + " imported";
            },
          ),
      );
      const { saved, queued, total, duplicates } = outcome;
      if (store !== getStore())
        throw Error("Journal changed. Check the previous destination.");
      const message = [
        (saved < total ? "Stopped · " : "") +
          saved +
          " of " +
          total +
          " imported",
        snapshot.duplicates + duplicates &&
          snapshot.duplicates + duplicates + " already included",
        snapshot.skipped && snapshot.skipped + " unsupported",
        queued && queued + " awaiting sync",
      ]
        .filter(Boolean)
        .join(" · ");
      result.textContent = message;
      bar.hidden = !total;
      toast(message);
      if (saved === total && !snapshot.skipped && !snapshot.outside) {
        sources = [];
        field("rows").value = "";
      }
    } catch (error) {
      result.textContent =
        "Stopped after " + bar.value + " confirmed. " + error.message;
      toast(result.textContent, true);
    } finally {
      cancel.hidden = true;
      lock(false);
      update();
      if (store === getStore() && bar.value) {
        render();
        dispatchEvent(new Event("tj:changed"));
      }
    }
  };
}
