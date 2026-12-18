import { $ } from "./ui.js";

// A response verifies the local extension, never the upstream trade feed.
export function setupExtensionLink(stopSharing, ready) {
  const resume = $("resume-receive");
  const key = "tj_auto_receive";
  const remembered = () => localStorage.getItem(key) === "on";
  let stale = false;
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
    if (stale) return status("Journal changed. Reload this tab.");
    clearTimeout(timeout);
    ping = crypto.randomUUID();
    if (receive.disabled) status("Checking extension…");
    window.postMessage({ journalPing: ping }, location.origin);
    timeout = setTimeout(() => {
      ping = null;
      if (receive.checked) pause();
      receive.disabled = true;
      resume.disabled = !remembered();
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
    receive.disabled = stale || !ready();
    resume.disabled = stale || (!ready() && !remembered());
    installed = data.version;
    pending = data.pending;
    showConnection();
    if (!stale && !receive.checked && remembered() && ready()) {
      receive.checked = true;
      receive.onchange();
    }
  });
  $("test-bridge").onclick = check;

  resume.checked = remembered();
  resume.onchange = () => {
    if (!resume.checked) {
      localStorage.removeItem(key);
      return pause();
    }
    localStorage.setItem(key, "on");
    if (!receive.checked) {
      receive.checked = true;
      receive.onchange();
    }
  };
  receive.onchange = () => {
    if (!receive.checked) {
      resume.checked = false;
      localStorage.removeItem(key);
      return pause();
    }
    navigator.locks
      .request("futuretracker-receiver", { ifAvailable: true }, (lock) => {
        if (!lock) {
          pause();
          status("Another journal tab is receiving. Turn it off there first.");
          return;
        }
        if (!receive.checked || stale || !ready()) return pause();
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
  window.addEventListener("tj:receiver-reset", () => {
    resume.checked = false;
    pause();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "tj_config" || event.key === null) {
      stale = true;
      clearTimeout(timeout);
      ping = null;
      pause();
      receive.disabled = true;
      resume.disabled = true;
      status("Journal changed. Reload this tab.");
    }
    if (event.key === key) {
      resume.checked = remembered();
      if (!resume.checked) pause();
    }
  });
  setInterval(() => {
    if (!stale && (receive.checked || dialog.open || remembered())) check();
  }, 15000);
  window.addEventListener("pagehide", () => {
    clearTimeout(timeout);
    ping = null;
    pause();
  });
  window.addEventListener("tj:journal-ready", () => {
    if (dialog.open || remembered()) check();
  });
  window.addEventListener("pageshow", () => {
    resume.checked = remembered();
    if (dialog.open || remembered()) check();
  });
  const connect = new URLSearchParams(location.search).get("connect");
  if (connect === "extension" || connect === "history") {
    window.addEventListener(
      "tj:journal-ready",
      () => {
        const url = new URL(location.href);
        url.searchParams.delete("connect");
        history.replaceState(history.state, "", url);
        toggle.click();
        const page = connect === "history" ? "source-ts" : "extension-setup";
        choices.find((choice) => choice.dataset.page === page).click();
      },
      { once: true },
    );
  } else if (remembered()) check();
}
