function initQueue() {
  const queue = document.querySelector("#queue");
  const rows = document.querySelector("#rows");
  const all = document.querySelector("#all");
  const discard = document.querySelector("#clear");
  const error = document.querySelector("#queueError");
  const selected = new Set();
  let entries = [],
    revision = 0,
    removing = false;

  function updateSelection() {
    all.checked = selected.size > 0 && selected.size === entries.length;
    all.indeterminate = selected.size > 0 && !all.checked;
    discard.disabled = removing || !selected.size;
    discard.textContent = selected.size
      ? "Discard selected (" + selected.size + ")"
      : "Discard selected";
  }

  function render() {
    const list = document.createDocumentFragment();
    if (queue.open) {
      for (const [key, row] of entries) {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = selected.has(key);
        box.onchange = () => {
          if (box.checked) selected.add(key);
          else selected.delete(key);
          updateSelection();
        };
        const amount = Number.isFinite(row.pnl)
          ? (row.pnl < 0 ? "-$" : "$") + Math.abs(row.pnl).toFixed(2)
          : "Unknown P&L";
        const exit = row.day ? row.day + " " + row.time + " ET" : row.time;
        const copy = row.n > 1 ? " · #" + row.n : "";
        label.append(
          box,
          row.name +
            " · " +
            row.symbol +
            " " +
            row.side +
            " × " +
            row.qty +
            " · " +
            amount +
            "\n" +
            exit +
            copy,
        );
        list.append(label);
      }
    }
    rows.replaceChildren(list);
    updateSelection();
  }

  async function refresh() {
    const current = ++revision;
    try {
      const pending = await chrome.storage.local.get(null);
      if (current !== revision) return;
      for (const key of selected)
        if (!Object.hasOwn(pending, key)) selected.delete(key);
      entries = Object.entries(pending).sort(
        ([, a], [, b]) =>
          String(a.name).localeCompare(String(b.name)) ||
          b.observed - a.observed,
      );
      document.querySelector("#pending").textContent =
        entries.length + " pending";
      queue.hidden = !entries.length;
      if (queue.hidden) queue.open = false;
      error.hidden = true;
      render();
    } catch {
      if (current !== revision) return;
      queue.hidden = true;
      document.querySelector("#pending").textContent = "";
      error.textContent = "Unable to read pending trades. Reopen the popup.";
      error.hidden = false;
    }
  }
  queue.ontoggle = () => {
    if (!queue.open) selected.clear();
    render();
  };
  all.onchange = () => {
    selected.clear();
    if (all.checked) for (const [key] of entries) selected.add(key);
    render();
  };
  discard.onclick = async () => {
    // Snapshot the selection so new arrivals never join a confirmed discard.
    const keys = [...selected];
    if (
      !keys.length ||
      !confirm(
        "Discard " +
          keys.length +
          " selected pending trade" +
          (keys.length === 1 ? "" : "s") +
          "?",
      )
    )
      return;
    removing = true;
    updateSelection();
    try {
      await chrome.storage.local.remove(keys);
      await refresh();
    } catch {
      error.textContent =
        "Could not discard trades. Check the queue and try again.";
      error.hidden = false;
    } finally {
      removing = false;
      updateSelection();
    }
  };
  chrome.storage.onChanged.addListener((_, area) => {
    if (area === "local") refresh();
  });
  refresh();
}

async function init() {
  initQueue();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const status = document.querySelector("#status");
  document.querySelector("#version").textContent =
    "v" + chrome.runtime.getManifest().version;
  if (/^https:\/\/(?:[\w-]+\.)*tradingview\.com\//i.test(tab.url)) {
    status.textContent = "TradingView";
    document.querySelector("#chart").hidden = false;
    for (const id of ["panel", "snapshot"])
      document.getElementById(id).onclick = async () => {
        try {
          const check = async () => {
            const [active] = await chrome.tabs.query({
              active: true,
              currentWindow: true,
            });
            if (active?.id !== tab.id || active.url !== tab.url) throw Error();
          };
          await check();
          if (id === "snapshot") {
            await chrome.tabs
              .sendMessage(tab.id, { hideForSnapshot: true })
              .catch(() => false);
            await check();
          }
          const shot =
            id === "snapshot"
              ? await chrome.tabs.captureVisibleTab(tab.windowId, {
                  format: "jpeg",
                  quality: 80,
                })
              : null;
          await check();
          const target = { tabId: tab.id };
          await chrome.scripting.executeScript({ target, files: ["panel.js"] });
          await chrome.tabs.sendMessage(tab.id, { showPanel: true, shot });
          window.close();
        } catch {
          status.textContent = "Reopen on an active TradingView chart.";
        }
      };
    return;
  }
  const allowed = /^https:\/\/(?:[\w-]+\.)*tradesystem\.io\//i.test(tab.url);
  document.querySelector("#stop").disabled = !allowed;
  document.querySelector("#permission").onchange = (e) => {
    for (const el of document.querySelectorAll("#watch,#pick"))
      el.disabled = !allowed || !e.target.checked;
  };
  if (!allowed) {
    document.querySelector("#controls").hidden = true;
    status.textContent = tab.url?.startsWith(
      "https://futuretracker.ethantam.dev/",
    )
      ? await chrome.tabs
          .sendMessage(tab.id, "journalStatus")
          .catch(() => "Refresh the journal to connect.")
      : "Open TradingView or TradeSystem.";
    return;
  }
  document.querySelector("#controls").hidden = false;
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["explorer.js", "watch.js"],
  });
  async function send(action) {
    status.textContent = await chrome.tabs.sendMessage(tab.id, action);
    if (action === "pick") window.close();
  }
  for (const action of ["pick", "watch", "stop"])
    document.getElementById(action).onclick = () => send(action);
  await send("status");
  setInterval(
    () =>
      send("status").catch(() => {
        status.textContent = "Tab changed. Reopen this popup.";
      }),
    1500,
  );
}
init().catch(
  () =>
    (document.querySelector("#status").textContent =
      "Unable to access this tab. Reload it and try again."),
);
