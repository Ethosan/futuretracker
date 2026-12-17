import { $ } from "./ui.js";

// A response verifies the local extension, never the upstream trade feed.
export function setupExtensionLink(stopSharing) {
  const root = document.documentElement;
  const receive = $("receive"),
    info = $("bridge-info"),
    toggle = $("sources-toggle");
  let ping, timeout, release;
  function pause() {
    root.dataset.tradeReceiver = "off";
    receive.checked = false;
    toggle.textContent = "Connect trades";
    toggle.removeAttribute("data-connected");
    release?.();
    release = null;
    stopSharing();
  }
  function check() {
    clearTimeout(timeout);
    ping = crypto.randomUUID();
    if (receive.disabled) info.textContent = "Checking extension…";
    window.postMessage({ journalPing: ping }, location.origin);
    timeout = setTimeout(() => {
      ping = null;
      if (receive.checked) pause();
      receive.disabled = true;
      info.removeAttribute("data-connected");
      info.textContent =
        "No reply. Install or reload the extension, then refresh this page.";
    }, 4000);
  }
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (
      !ping ||
      event.source !== window ||
      event.origin !== location.origin ||
      data?.journalPong !== ping ||
      typeof data.version !== "string" ||
      !Number.isSafeInteger(data.pending)
    )
      return;
    clearTimeout(timeout);
    ping = null;
    receive.disabled = false;
    info.dataset.connected = "";
    const text =
      "Extension " + data.version + " connected · " + data.pending + " pending";
    if (info.textContent !== text) info.textContent = text;
  });
  $("test-bridge").onclick = check;
  $("extension-setup").ontoggle = (e) => {
    if (e.target.open) check();
  };
  receive.onchange = () => {
    if (!receive.checked) return pause();
    navigator.locks
      .request("futuretracker-receiver", { ifAvailable: true }, (lock) => {
        if (!lock) {
          pause();
          info.textContent =
            "Another journal tab is receiving. Turn it off there first.";
          return;
        }
        if (!receive.checked) return;
        root.dataset.tradeReceiver = "on";
        toggle.textContent = "Receiver on";
        toggle.dataset.connected = "";
        return new Promise((resolve) => {
          release = resolve;
        });
      })
      .catch(() => {
        pause();
        info.textContent = "This browser cannot start a receiver.";
      });
  };
  setInterval(() => {
    if (receive.checked || (!$("sources").hidden && $("extension-setup").open))
      check();
  }, 15000);
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", () => {
    if ($("extension-setup").open) check();
  });
}
