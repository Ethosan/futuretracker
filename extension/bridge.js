// The journal opts in per tab. Only remove a batch after successful persistence.
let busy = false;
async function deliver() {
  if (busy || document.documentElement.dataset.tradeReceiver !== "on") return;
  busy = true;
  try {
    const pending = Object.entries(await chrome.storage.local.get(null)).slice(
      0,
      100,
    );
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
      }
      const timer = setTimeout(() => finish(false), 30000);
      window.addEventListener("message", ack);
      window.postMessage(
        { token, tradeBatch: pending.map(([, row]) => row) },
        location.origin,
      );
    });
    if (accepted)
      await chrome.storage.local.remove(pending.map(([key]) => key));
  } finally {
    busy = false;
  }
}
setInterval(deliver, 2500);
document.documentElement.dataset.tradeBridge = "ready";
