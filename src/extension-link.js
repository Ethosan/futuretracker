import { $ } from "./ui.js";

// A response verifies the local extension, never the upstream trade feed.
export function setupExtensionLink(stopSharing) {
  const root = document.documentElement;
  const receive = $("receive"),
    info = $("bridge-info"),
    toggle = $("sources-toggle");
  const dialog = $("sources");
  const title = $("source-title");
  const back = $("source-back");
  const choices = [...dialog.querySelectorAll("[data-page]")];
  function showPage(choice) {
    const page = choice ? $(choice.dataset.page) : $("source-list");
    for (const panel of dialog.querySelectorAll(":scope > div"))
      panel.hidden = panel !== page;
    title.textContent =
      choice?.querySelector("b").textContent ?? "Connect trades";
    back.hidden = !choice;
    $("capture-status").textContent = "";
    dialog.scrollTop = 0;
    if (!dialog.open) return;
    if (choice)
      (
        page.querySelector(
          "input:not([type=checkbox]):not([hidden]):enabled",
        ) || title
      ).focus();
    else title.focus();
  }
  for (const choice of choices)
    choice.onclick = () => {
      showPage(choice);
      back.onclick = () => {
        showPage();
        choice.focus();
      };
    };
  toggle.onclick = () => {
    showPage();
    dialog.showModal();
    toggle.setAttribute("aria-expanded", "true");
    check();
  };
  $("source-close").onclick = () => dialog.close();
  dialog.onclose = () => toggle.setAttribute("aria-expanded", "false");
  dialog.onclick = (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  };
  function status(text, version) {
    for (const node of [info, $("link-state")]) {
      const label =
        node === info || !version ? text : "v" + version + " / " + text;
      if (node.textContent !== label) node.textContent = label;
      node.toggleAttribute(
        "data-connected",
        Boolean(version && root.dataset.tradeReceiver === "on"),
      );
    }
  }
  let ping,
    timeout,
    release,
    installed,
    pending = 0;
  function showConnection() {
    if (!installed) return;
    status(
      (root.dataset.tradeReceiver === "on" ? "Receiver on" : "Receiver off") +
        (pending ? " / " + pending + " pending" : ""),
      installed,
    );
  }
  function pause() {
    root.dataset.tradeReceiver = "off";
    receive.checked = false;
    toggle.textContent = "Connect trades";
    toggle.removeAttribute("data-connected");
    release?.();
    release = null;
    stopSharing();
    showConnection();
  }
  function check() {
    clearTimeout(timeout);
    ping = crypto.randomUUID();
    if (receive.disabled) status("Checking extension…");
    window.postMessage({ journalPing: ping }, location.origin);
    timeout = setTimeout(() => {
      ping = null;
      if (receive.checked) pause();
      receive.disabled = true;
      installed = null;
      status("Disconnected");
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
    installed = data.version;
    pending = data.pending;
    showConnection();
  });
  $("test-bridge").onclick = check;

  receive.onchange = () => {
    if (!receive.checked) return pause();
    navigator.locks
      .request("futuretracker-receiver", { ifAvailable: true }, (lock) => {
        if (!lock) {
          pause();
          status("Another journal tab is receiving. Turn it off there first.");
          return;
        }
        if (!receive.checked) return;
        root.dataset.tradeReceiver = "on";
        showConnection();
        toggle.textContent = "Receiver on";
        toggle.dataset.connected = "";
        return new Promise((resolve) => {
          release = resolve;
        });
      })
      .catch(() => {
        pause();
        status("This browser cannot start a receiver.");
      });
  };
  setInterval(() => {
    if (receive.checked || dialog.open) check();
  }, 15000);
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", () => {
    if (dialog.open) check();
  });
}
