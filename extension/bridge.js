// The journal opts in per tab. Only remove a batch after successful persistence.
chrome.runtime.sendMessage?.("journalOpen").catch(() => {});
let busy = false;
const held = new Set();
// Test the journal connection without sending any account or trade data.
window.addEventListener("message", async (event) => {
  if (
    event.source !== window ||
    event.origin !== location.origin ||
    typeof event.data?.journalPing !== "string"
  )
    return;
  try {
    const pending = Object.keys(await chrome.storage.local.get(null)).filter(
      (key) => key !== "autoCapture",
    ).length;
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
  if (action === "journalStatus") {
    reply(
      document.documentElement.dataset.tradeReceiver === "on"
        ? "Journal ready to receive"
        : "Journal open · receiving off",
    );
  }
});
async function deliver() {
  if (busy || document.documentElement.dataset.tradeReceiver !== "on") return;
  busy = true;
  try {
    const pending = Object.entries(await chrome.storage.local.get(null))
      .filter(([key]) => key !== "autoCapture" && !held.has(key))
      .slice(0, 100);
    if (!pending.length) return;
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
    if (accepted) {
      const keys = [];
      pending.forEach(([key], index) => {
        if (accepted === true || accepted.includes(index)) keys.push(key);
        else held.add(key);
      });
      if (keys.length) await chrome.storage.local.remove(keys);
    }
  } finally {
    busy = false;
  }
}
setInterval(
  () =>
    deliver().catch(() => {
      delete document.documentElement.dataset.tradeBridge;
    }),
  2500,
);
document.documentElement.dataset.tradeBridge = "ready";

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
