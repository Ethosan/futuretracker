async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const status = document.querySelector("#status");
  async function updateCount() {
    const pending = Object.keys(await chrome.storage.local.get(null)).length;
    document.querySelector("#pending").textContent = pending + " pending";
    document.querySelector("#clear").hidden = !pending;
  }
  await updateCount();
  chrome.storage.onChanged.addListener(updateCount);
  document.querySelector("#version").textContent =
    "v" + chrome.runtime.getManifest().version;
  document.querySelector("#clear").onclick = async () => {
    if (confirm("Discard pending trades from all tabs?")) {
      await chrome.storage.local.clear();
      window.close();
    }
  };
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
