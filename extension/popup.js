async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const status = document.querySelector("#status");
  const pending = Object.keys(await chrome.storage.local.get(null)).length;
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
    status.textContent = "Open TradeSystem to start. Pending: " + pending;
    return;
  }
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["watch.js"],
  });
  async function send(action) {
    status.textContent =
      (await chrome.tabs.sendMessage(tab.id, action)) +
      " · Pending: " +
      pending;
    if (action === "pick") window.close();
  }
  for (const action of ["pick", "watch", "stop"])
    document.getElementById(action).onclick = () => send(action);
  await send("status");
}
init().catch(
  () =>
    (document.querySelector("#status").textContent =
      "Unable to access this tab. Reload it and try again."),
);
