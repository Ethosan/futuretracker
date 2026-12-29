import { guidePlan } from "./guide.js";
import { writeHistory } from "../import-history.js";
// Takes closed trades from the Floe extension while this tab is open, so trades log themselves.
// Same message protocol as the classic page (extension/bridge.js): a batch, then an ack or a partial ack.
import { fromRecorder } from "../closed-trades.js";
import { tradingDayOf, isoLocal } from "./market.js";
import { getStore } from "../state.js";
import { tradeToRow, outcomeOf } from "../trade.js";
import { app, accountByLabel, saveRecords, refreshTrades, ensureHeaders } from "./store.js";
import { accountFromLabel, matchSavedPlan } from "./model.js";
import { guessSession } from "./sheets/trade.js";

const OFF_KEY = "tj2_receive";
const root = document.documentElement;
export const receiver = { wanted: true, on: false, delayed: false, installed: "", pending: 0, last: "", note: "" };
const listeners = new Set();
export const onReceiver = (fn) => listeners.add(fn);
const tell = () => listeners.forEach((fn) => fn());

let started = false;
let release = null;
let ping = null;
let timer = null;

const ready = () => !app.demo && app.loaded && !!getStore();

export function setReceiving(on) {
  receiver.wanted = on;
  if (app.demo) return;
  if (on) localStorage.removeItem(OFF_KEY);
  else localStorage.setItem(OFF_KEY, "off");
  on ? claim() : stop();
}

function stop() {
  root.dataset.tradeReceiver = "off";
  receiver.on = false;
  release?.();
  release = null;
  tell();
}

function claim() {
  if (receiver.on || !receiver.wanted || !ready()) return tell();
  if (!navigator.locks) {
    receiver.on = true;
    root.dataset.tradeReceiver = "on";
    return tell();
  }
  navigator.locks
    .request("floe-receiver", { ifAvailable: true }, (lock) => {
      // A focus ping can race the initial claim before its callback runs.
      if (receiver.on || !receiver.wanted || !ready()) return;
      if (!lock) {
        receiver.note = "Another Floe tab is taking trades.";
        return tell();
      }
      receiver.note = "";
      receiver.on = true;
      root.dataset.tradeReceiver = "on";
      tell();
      return new Promise((resolve) => (release = resolve));
    })
    .catch(() => {
      receiver.note = "This browser can't take trades from the extension.";
      tell();
    });
}

export function checkExtension() {
  ping = crypto.randomUUID?.() || String(Math.random());
  clearTimeout(timer);
  window.postMessage({ journalPing: ping }, location.origin);
  timer = setTimeout(() => {
    // Keep accepting a late reply until the next probe replaces its token.
    receiver.delayed = receiver.delayed || !!receiver.installed;
    receiver.installed = "";
    receiver.pending = 0;
    tell();
  }, 4000);
}

// Fills what can be worked out, so a delivered trade needs no typing.
export function details(trade) {
  const t = { ...trade };
  t.session = t.session || guessSession(t.date, t.exitTime);
  t.outcome = t.outcome || outcomeOf(Number(t.netPnl) || 0);
  if (app.settings.defaultLocation && !t.location) t.location = app.settings.defaultLocation;
  t.source ||= "TradeSystem";
  return t;
}
function complete(trade) {
  const t = details(trade);
  // The extension reads the exit on this device's calendar. Keep the exact moment, then file the trade
  // under its futures trading day.
  if (!t.exitAt && t.date && t.exitTime) t.exitAt = isoLocal(new Date(`${t.date}T${t.exitTime.length === 5 ? t.exitTime + ":00" : t.exitTime}`));
  t.date = tradingDayOf(t.date, t.exitTime);
  return t;
}

export async function receive(batch) {
  const indices = [];
  const items = [];
  batch.forEach((row, index) => {
    const item = fromRecorder(row);
    if (item) {
      indices.push(index);
      items.push({ ...item, row });
    }
  });
  // New account IDs become full accounts, read from the name the platform shows.
  const fresh = new Map();
  for (const { trade, row } of items) {
    if (row.kind === "pair" || row.kind === "paper" || accountByLabel(trade.account) || fresh.has(trade.account)) continue;
    const day = tradingDayOf(trade.date, trade.exitTime);
    const acc = accountFromLabel(row.name, trade.account, { activatedAt: day, purchasedAt: day });
    if (!acc) continue;
    // A plan you saved by hand before fills the rules the app doesn't know.
    // With "Add new ones by itself" on, it needs no checking either.
    const saved = matchSavedPlan(acc, app.plans);
    if (saved) Object.assign(acc, { rules: JSON.parse(JSON.stringify(saved.rules)), planTemplate: saved.id, cost: saved.price ?? acc.cost, checked: saved.autoAdd !== false });
    fresh.set(trade.account, acc);
  }
  if (fresh.size) await saveRecords([...fresh.values()]);
  let count = 0;
  const store = getStore();
  const run = async () => {
    const have = new Set(app.trades.map((t) => t.id));
    if (store.kind === "local") for (const t of await store.loadTrades()) have.add(t.id);
    for (const { trade } of items) {
      if (have.has(trade.id)) continue;
      await ensureHeaders();
      await store.append(tradeToRow(complete(trade)));
      have.add(trade.id);
      count++;
    }
  };
  if (navigator.locks) await navigator.locks.request("floe-import", run);
  else await run();
  if (count) await refreshTrades();
  return { count, skipped: batch.length - items.length, indices, accounts: fresh.size };
}

// Short-lived preview, scoped to this receiving journal. No writes from a paste alone.
let pendingGuide;
async function guideRequest(request){
  const store=getStore();
  const active=()=>receiver.on && ready() && store===getStore();
  const accounts=app.accounts.map(a=>a.label);
  if(!request.text && !request.confirm)return {accounts};
  const account=request.account;
  if(!accounts.includes(account))throw Error("Select a current Floe account.");
  if(request.confirm){
    const job=pendingGuide;
    if(!job || job.id!==request.confirm || store!==job.store || job.account!==account || Date.now()>job.expires)
      throw Error("Preview expired. Check again before saving.");
    pendingGuide=null;
    const save=async()=>{
      const saved=await store.loadTrades();
      const plan=guidePlan(job.text,account,saved,job.at);
      if(!active() || store.stale || JSON.stringify(plan)!==job.snapshot)
        throw Error("Your journal changed. Check again.");
      await ensureHeaders();
      if(!active())throw Error("Reconnect Floe.");
      let queued=0;
      if(plan.create.length){
        const result=await writeHistory(store,plan.create.map(t=>tradeToRow(details(t))),active,()=>{});
        if(result.saved!==result.total)throw Error("Save interrupted. Check again.");
        queued=result.queued;
      }
      for(const t of plan.update){
        if(!active())throw Error("Reconnect Floe.");
        if((await store.update(tradeToRow(t)))?.status==="queued")queued++;
      }
      await refreshTrades();
      if(!active())throw Error("Reconnect Floe.");
      return {queued,checked:true};
    };
    return navigator.locks ? navigator.locks.request("floe-import",save) : save();
  }
  if(typeof request.text!=="string" || request.text.length>100000)throw Error("Paste one page at a time.");
  const saved=await store.loadTrades();
  if(!active() || store.stale)throw Error("Reconnect Floe to check saved trades.");
  const at=Date.now();
  const plan=guidePlan(request.text,account,saved,at);
  const id=crypto.randomUUID();
  const count=plan.create.length+plan.update.length;
  if(count)pendingGuide={id,store,at,account,text:request.text,expires:at+120000,snapshot:JSON.stringify(plan)};
  return {rows:plan.rows.map(r=>app.hideMoney?{...r,pnl:null}:r),source:plan.source,range:plan.range,
    page:plan.page,count,confirm:count?id:null};
}

export function startReceiver({ toast } = {}) {
  if (started || app.demo) return;
  started = true;
  receiver.wanted = localStorage.getItem(OFF_KEY) !== "off";
  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data || {};
    if (ping && data.journalPong === ping && typeof data.version === "string") {
      clearTimeout(timer);
      ping = null;
      receiver.delayed = false;
      receiver.installed = data.version;
      receiver.pending = Number.isSafeInteger(data.pending) ? data.pending : 0;
      claim();
      return tell();
    }
    if (!receiver.on || root.dataset.tradeReceiver !== "on" || !root.dataset.tradeBridge) return;
    if(data.floeGuide && event.ports?.[0]){
      const port=event.ports[0];
      try{port.postMessage(await guideRequest(data.floeGuide))}
      catch(error){port.postMessage({error:error.message || "Check your journal before retrying."})}
      return;
    }
    const { token, tradeBatch } = data;
    if (typeof token !== "string" || !Array.isArray(tradeBatch) || tradeBatch.length > 100) return;
    try {
      const r = await receive(tradeBatch);
      if (r.indices.length) receiver.last = new Date().toISOString();
      if (r.count) toast?.(r.count === 1 ? "1 trade came in" : r.count + " trades came in");
      if (r.accounts) toast?.(r.accounts === 1 ? "Added 1 account from its name" : `Added ${r.accounts} accounts from their names`);
      receiver.note = r.skipped ? r.skipped + " rows weren't futures closes and stay in the extension." : "";
      tell();
      if (r.indices.length !== tradeBatch.length) window.postMessage({ partial: token, indices: r.indices }, location.origin);
      else window.postMessage({ received: token }, location.origin);
    } catch (e) {
      receiver.note = e.message || "Couldn't save the trades. They stay in the extension.";
      tell();
    }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "tj_config" || e.key === null) stop();
  });
  window.addEventListener("pagehide", stop);
  window.addEventListener("focus", checkExtension);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkExtension();
  });
  claim();
  checkExtension();
  setInterval(() => {
    if (!receiver.on) claim();
    checkExtension();
  }, 15000);
}
