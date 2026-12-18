import { setupExtensionLink } from "./extension-link.js";
import { state, getStore, getBook } from "./state.js";
import { $, toast } from "./ui.js";
import { normalizeTrade } from "./trade.js";
import {
  fromTradingView,
  fromTradeSystem,
  pastedTrades,
} from "./closed-trades.js";
import { imageDb } from "./screenshots.js";

let shot;
export function refreshAccounts() {
  const select = $("journal-account");
  const book=getBook();
  const names = [
    ...new Set(
      [...state.trades,...book.payments,...book.history]
        .map((t) => t.account)
        .filter((name) => name && !["Live", "Prop", "all"].includes(name)),
    ),
  ].sort();
  const options = ["all", "Live", "Prop", ...names];
  if (!options.includes(state.account)) options.push(state.account);
  const signature = JSON.stringify(options);
  if (select.dataset.options !== signature) {
    select.dataset.options = signature;
    select.replaceChildren(
      ...options.map(
        (name) => new Option(name === "all" ? "All accounts" : name==="Prop"?"All prop accounts":name, name),
      ),
    );
    const field = $("f-account");
    const selected = field.value;
    for (const option of [...field.options].slice(3))
      if (option.value !== selected) option.remove();
    for (const name of names)
      if (![...field.options].some((o) => o.value === name))
        field.add(new Option(name, name));
  }
  select.value = state.account;
  for (const [id, prefix] of [["ts-name","Prop · TradeSystem · "],["paper-name","Paper · TradingView · "]]) {
    const field=$(id);
    if (field.disabled || (field.value && field.value!==field.dataset.prefill)) continue;
    if (id==="ts-name" && $("ts-rows").value.trim()) continue;
    field.value=field.dataset.prefill=state.account.startsWith(prefix)?state.account.slice(prefix.length):"";
  }
  $("account-options").replaceChildren(...["Live","Prop",...names].map(name=>new Option(name,name)));
  if (shot && shot.account !== state.account) stopSharing();
}

function stopSharing() {
  if (!shot) return;
  $("shot-state").textContent = "Capture a shared chart tab";
  $("shot-state").removeAttribute("data-connected");
  shot?.video.srcObject.getTracks().forEach((track) => track.stop());
  shot = null;
  $("share-chart").textContent = "Share chart tab";
  $("shot-info").textContent = "Chart sharing stopped.";
  $("shot-symbol").disabled = false;
}

async function shareChart() {
  if (shot) return stopSharing();
  const account = state.account;
  if (!account.startsWith("Prop · TradeSystem · ") || !$("receive").checked)
    throw Error(
      "Enable TradeSystem and filter to a single connected account first.",
    );
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });
  const track = stream.getVideoTracks()[0];
  if (
    track.getSettings().displaySurface !== "browser" ||
    state.account !== account ||
    !$("receive").checked
  ) {
    track.stop();
    throw Error("Choose a browser tab and keep the account selected.");
  }
  const video = document.createElement("video");
  video.muted = true;
  video.srcObject = stream;
  shot = { video, account, start: Date.now(), symbol: $("shot-symbol").value };
  track.onended = stopSharing;
  $("shot-state").textContent = "Sharing " + shot.symbol;
  $("shot-state").dataset.connected = "";
  $("shot-symbol").disabled = true;
  $("share-chart").textContent = "Stop sharing";
  $("shot-info").textContent =
    "Saving new " +
    shot.symbol +
    " exit screenshots locally for " +
    account +
    ".";
  try {
    await video.play();
  } catch (err) {
    stopSharing();
    throw err;
  }
}

async function attachShot({ trade, stamp, row }) {
  if (
    !shot ||
    !row ||
    row.initial ||
    row.observed < shot.start ||
    trade.account !== shot.account ||
    trade.instrument !== shot.symbol ||
    Date.now() - row.observed > 15000 ||
    Math.abs(Date.now() - stamp) > 90000
  )
    return;
  const { video } = shot;
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  if (!canvas.width || video.readyState < 2) throw Error("Chart unavailable.");
  canvas.getContext("2d").drawImage(video, 0, 0);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob || video !== shot?.video) return;
  const key = crypto.randomUUID();
  await imageDb().set(key, blob);
  trade.chart = "device:" + key;
}

export function setupCapture(setAccount, render) {
  const root = document.documentElement;
  const status = (message) => ($("capture-status").textContent = message);
  const fail = (error) => {
    status(error.message);
    toast(error.message, true);
  };
  const enabled = () => !state.demo && state.loadedAt && getStore();
  $("journal-account").onchange = (e) => setAccount(e.target.value);
  $("sources-toggle").hidden = state.demo;
  if (!state.demo) setupExtensionLink(stopSharing, enabled);

  $("share-chart").hidden = !navigator.mediaDevices?.getDisplayMedia;
  if ($("share-chart").hidden) {
    $("shot-symbol").hidden = true;
    $("shot-info").textContent = "Tab sharing is unavailable in this browser.";
  }
  $("share-chart").onclick = () => shareChart().catch(fail);

  async function save(items, skipped = 0) {
    if (!enabled()) throw Error("Wait for your journal to load.");
    const store = getStore();
    await navigator.locks.request("futuretracker-import", async () => {
      if (store !== getStore()) throw Error("Journal changed. Reconnect.");
      const existing = new Set(state.trades.map((t) => t.id));
      if (store.kind === "local")
        for (const t of await store.loadTrades()) existing.add(t.id);
      let count = 0,
        missed = 0;
      for (const item of items) {
        const { trade } = item;
        if (existing.has(trade.id)) continue;
        if (item.row && !$("receive").checked) throw Error("Receiving paused.");
        try {
          await attachShot(item);
        } catch {
          missed++;
        }
        const result = await store.append(trade);
        existing.add(trade.id);
        state.trades.push({
          ...normalizeTrade(trade),
          pending: result?.status === "queued",
        });
        count++;
      }
      if (count) {
        render();
        dispatchEvent(new Event("tj:changed"));
      }
      status(
        count +
          " new closes · " +
          skipped +
          " unsupported · " +
          missed +
          " failed screenshots",
      );
    });
  }

  window.addEventListener("message", async (event) => {
    if (
      event.source !== window ||
      event.origin !== location.origin ||
      !enabled() ||
      root.dataset.tradeReceiver !== "on" ||
      !root.dataset.tradeBridge
    )
      return;
    const { token, tradeBatch } = event.data || {};
    if (
      typeof token !== "string" ||
      !Array.isArray(tradeBatch) ||
      tradeBatch.length > 100
    )
      return;
    try {
      const indices = [];
      const items = tradeBatch.flatMap((row, index) => {
        const item = fromTradeSystem(row);
        if (item) indices.push(index);
        return item ? [{ ...item, row }] : [];
      });
      await save(items, tradeBatch.length - items.length);
      $("last-delivery").textContent = "Last delivery at " + new Date().toLocaleTimeString() +
        " · " + $("capture-status").textContent;
      if (items.length !== tradeBatch.length) {
        $("last-delivery").textContent += " / Unsupported rows kept pending.";
        window.postMessage({ partial: token, indices }, location.origin);
        return;
      }
      window.postMessage({ received: token }, location.origin);
    } catch (error) {
      fail(error);
    }
  });

  function preview() {
    const text = $("ts-rows").value.trim();
    const name = $("ts-name").value.trim();
    const output = $("ts-preview");
    output.textContent = "";
    if (!text) return;
    if (!name) {
      output.textContent = "Enter an account ID";
      return;
    }
    try {
      const {items, skipped} = pastedTrades(text, name);
      const saved = new Set(state.trades.map(t=>t.id));
      const fresh = items.filter(item=>!saved.has(item.trade.id));
      const sum = fresh.reduce((n,item)=>n+item.trade.netPnl,0);
      output.textContent = [fresh.length+" new",sum.toLocaleString("en-US",{style:"currency",currency:"USD"}),
        items.length>fresh.length?(items.length-fresh.length)+" saved":"",
        skipped?skipped+" skipped":""].filter(Boolean).join(" · ");
    } catch (error) { output.textContent=error.message; }
  }
  $("ts-rows").oninput=preview;
  $("ts-name").oninput=preview;
  $("ts-import").onclick = async () => {
    try {
      const { items, skipped } = pastedTrades(
        $("ts-rows").value,
        $("ts-name").value.trim(),
      );
      await save(items, skipped);
      if (!skipped) $("ts-rows").value = "";
      preview();
    } catch (err) {
      fail(err);
    }
  };

  async function read(file, name) {
    const { trades, skipped } = fromTradingView(await file.text(), name);
    await save(
      trades.map((trade) => ({ trade })),
      skipped,
    );
  }
  const paperName = () => $("paper-name").value.trim();
  $("paper-open").onclick = () => $("paper-file").click();
  $("paper-file").onchange = (e) => {
    const file = e.target.files[0];
    if (file) read(file, paperName()).catch(fail);
    e.target.value = "";
  };
  let watcher;
  const watch = $("paper-watch");
  watch.hidden = !window.showOpenFilePicker;
  function stop() {
    clearInterval(watcher);
    watcher = null;
    $("paper-name").disabled = false;
    $("paper-state").textContent = "Paper trading \u00b7 CSV";
    $("paper-state").removeAttribute("data-connected");
    watch.textContent = "Watch export file";
  }
  watch.onclick = async () => {
    if (watcher) return stop();
    const name = paperName();
    if (!name) return fail(Error("Enter a paper account name first."));
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [
          { description: "Balance History", accept: { "text/csv": [".csv"] } },
        ],
      });
      let last,
        busy = false;
      const check = async () => {
        if (busy) return;
        busy = true;
        try {
          const file = await handle.getFile();
          if (file.lastModified !== last && watcher) {
            await read(file, name);
            last = file.lastModified;
          }
        } catch (error) {
          stop();
          fail(error);
        } finally {
          busy = false;
        }
      };
      $("paper-name").disabled = true;
      $("paper-state").textContent = "Watching CSV";
      $("paper-state").dataset.connected = "";
      watch.textContent = "Stop watching";
      watcher = setInterval(check, 5000);
      await check();
    } catch (error) {
      if (error.name !== "AbortError") fail(error);
    }
  };
  addEventListener("pagehide", () => {
    stop();
  });
}
