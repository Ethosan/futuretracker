async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const status = document.querySelector("#status");
  async function updateCount() {
    const pending = Object.keys(await chrome.storage.local.get(null)).length;
    document.querySelector("#pending").textContent = pending + " pending";
    document.querySelector("#clear").disabled = !pending;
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
      : "Open your journal to connect.";
    return;
  }
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["watch.js"],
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
