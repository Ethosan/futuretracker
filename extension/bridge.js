// The journal opts in per tab. Only remove a batch after successful persistence.
chrome.runtime.sendMessage?.("journalOpen").catch(() => {});
let busy = false;
const held = new Set();
const changed = new Set();
const root = document.documentElement;
const local = chrome.storage.local;
let requested = false;
let retry;

async function queueKeys() {
  const keys = local.getKeys ? await local.getKeys() : Object.keys(await local.get(null));
  return keys.filter((key) => key !== "autoCapture");
}
// Test the journal connection without sending any account or trade data.
window.addEventListener("message", async (event) => {
  if (
    event.source !== window ||
    event.origin !== location.origin ||
    typeof event.data?.journalPing !== "string"
  )
    return;
  try {
    const pending = (await queueKeys()).length;
    root.dataset.tradeBridge = "ready";
    window.postMessage(
      {
        journalPong: event.data.journalPing,
        version: chrome.runtime.getManifest().version,
        pending,
      },
      location.origin,
    );
  } catch {
    // A disabled or reloaded extension must be detected as disconnected.
    delete document.documentElement.dataset.tradeBridge;
  }
});
chrome.runtime.onMessage.addListener((action, _sender, reply) => {
  if(action?.floeGuide && root.dataset.tradeReceiver==="on"){
    const {port1,port2}=new MessageChannel();
    const timer=setTimeout(()=>{port1.close();reply({error:"Refresh Floe, then check again."})},30000);
    port1.onmessage=e=>{clearTimeout(timer);port1.close();reply(e.data)};
    window.postMessage(action,location.origin,[port2]);
    return true;
  }
  if (action === "journalStatus") {
    // Marketing and support pages also load the bridge for installation checks.
    if (!root.dataset.tradeReceiver) return reply(null);
    reply(
      document.documentElement.dataset.tradeReceiver === "on"
        ? "Journal ready to receive"
        : "Journal open · receiving off",
    );
  }
});
// Coalesce arrivals during a save. Never overlap two acknowledgements.
async function deliver() {
  if (root.dataset.tradeReceiver !== "on") return;
  requested = true;
  if (busy) return;
  busy = true;
  requested = false;
  clearTimeout(retry);
  changed.clear();
  try {
    const keys = (await queueKeys()).filter((key) => !held.has(key));
    root.dataset.tradeBridge = "ready";
    if (!keys.length || root.dataset.tradeReceiver !== "on") return;
    const pending = Object.entries(await local.get(keys.slice(0, 100)));
    if (!pending.length || root.dataset.tradeReceiver !== "on") return;
    const token = crypto.randomUUID();
    const accepted = await new Promise((resolve) => {
      function finish(value) {
        clearTimeout(timer);
        window.removeEventListener("message", ack);
        resolve(value);
      }
      function ack(e) {
        if (
          e.source === window &&
          e.origin === location.origin &&
          e.data?.received === token
        )
          finish(true);
        else if (
          e.source === window &&
          e.origin === location.origin &&
          e.data?.partial === token &&
          Array.isArray(e.data.indices)
        )
          finish(e.data.indices);
      }
      const timer = setTimeout(() => finish(false), 30000);
      window.addEventListener("message", ack);
      window.postMessage(
        { token, tradeBatch: pending.map(([, row]) => row) },
        location.origin,
      );
    });
    if (!accepted) {
      retry = setTimeout(deliver, 2500);
      return;
    }
    const saved = [];
    pending.forEach(([key], index) => {
      // A replacement arriving during this save needs its own acknowledgement.
      if (changed.has(key)) return;
      if (accepted === true || accepted.includes(index)) saved.push(key);
      else held.add(key);
    });
    if (saved.length) {
      await local.remove(saved);
      chrome.runtime.sendMessage?.("delivered").catch(() => {});
    }
    if (keys.length > 100) requested = true;
  } catch {
    delete root.dataset.tradeBridge;
    if (chrome.runtime?.id) retry = setTimeout(deliver, 2500);
  } finally {
    busy = false;
    if (requested) void deliver();
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  let added = false;
  for (const [key, change] of Object.entries(changes)) {
    if (key === "autoCapture") continue;
    held.delete(key);
    if (busy) changed.add(key);
    if ("newValue" in change) added = true;
  }
  if (added) void deliver();
});
new MutationObserver(deliver).observe(root, {
  attributes: true,
  attributeFilter: ["data-trade-receiver"],
});
root.dataset.tradeBridge = "ready";
void deliver();

const draftKey = new URLSearchParams(location.search).get("draft");
if (draftKey) {
  const check = setInterval(async () => {
    if (document.documentElement.dataset.chartReady !== draftKey) return;
    clearInterval(check);
    const plan = await chrome.runtime
      .sendMessage({ readPlan: draftKey })
      .catch(() => null);
    window.postMessage({ chartDraft: draftKey, plan }, location.origin);
  }, 250);
  setTimeout(() => clearInterval(check), 900000);
}
