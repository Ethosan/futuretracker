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
    const focus = rows.contains?.(document.activeElement)
      ? document.activeElement.tradeKey
      : null;
    let restore;
    const list = document.createDocumentFragment();
    if (queue.open) {
      for (const [key, row] of entries) {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.tradeKey = key;
        if (key === focus) restore = box;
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
            (row.instrument || row.symbol) +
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
    if (focus) (restore || all).focus();
    updateSelection();
  }

  async function refresh() {
    const current = ++revision;
    try {
      const { autoCapture, ...pending } = await chrome.storage.local.get(null);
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
  const get = (id) => document.getElementById(id);
  async function journalStatus() {
    const store = chrome.storage.session;
    const keys = store.getKeys ? (await store.getKeys()).filter(key =>
      key.startsWith("journal:") || key === "lastCapture" || key === "lastDelivery") : null;
    const session = await store.get(keys);
    const signals = await Promise.all(Object.entries(session)
      .filter(([key]) => key.startsWith("journal:"))
      .map(([, item]) => chrome.tabs.sendMessage(item.tab, "journalStatus").catch(() => null)));
    const ready = signals.includes("Journal ready to receive");
    get("journal").hidden = ready;
    get("delivery").dataset.ready = String(ready);
    get("delivery").textContent = ready ? "Journal ready to receive"
      : signals.some(Boolean) ? "Receiving off" : "Journal disconnected";
    get("connect-step").textContent = ready ? "Connected to your journal." : "Open Floe and enable receiving.";
    const when = stamp => stamp ? new Date(stamp).toLocaleString(undefined, {dateStyle:"short",timeStyle:"medium"}) : "None this session";
    get("last-capture").textContent = when(session.lastCapture);
    get("last-delivery").textContent = when(session.lastDelivery);
  }
  if (chrome.storage.session) {
    const check = () => journalStatus().catch(() => {
      get("delivery").textContent = "Could not check journal";
      get("delivery").dataset.ready = "false";
      get("journal").hidden = false;
    });
    check();
    setInterval(check, 2500);
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const status = document.querySelector("#status");
  document.querySelector("#version").textContent =
    "v" + chrome.runtime.getManifest().version;
  if (/^https:\/\/(?:[\w-]+\.)*(?:tradingview|tradovate)\.com\//i.test(tab.url)) {
    status.textContent = new URL(tab.url).hostname.endsWith("tradovate.com") ? "Tradovate" : "TradingView";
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
            const hidden = await chrome.tabs
              .sendMessage(tab.id, { hideForSnapshot: true })
              .catch(() => false);
            if (hidden === "editing") {
              status.textContent = "Finish editing the current snapshot first.";
              return;
            }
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
          await chrome.scripting.executeScript({ target, files: ["overlay.js", "panel.js"] });
          await chrome.tabs.sendMessage(tab.id, { showPanel: true, shot });
          window.close();
        } catch {
          status.textContent = "Reopen on an active chart tab.";
        }
      };
    return;
  }
  const allowed = /^https:\/\/(?:[\w-]+\.)*tradesystem\.io\//i.test(tab.url);
  if (!allowed) {
    status.textContent = tab.url?.startsWith("https://floejournal.com/")
      ? await chrome.tabs
          .sendMessage(tab.id, "journalStatus")
          .catch(() => "Refresh the journal to connect.")
      : "Open TradingView or Tradovate for chart tools, or TradeSystem for capture.";
    return;
  }
  const origin = new URL(tab.url).origin;
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["explorer.js", "watch.js"],
  });
  get("controls").hidden = false;
  get("showGuide").onclick=async()=>{
    try{
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:["guide.js"]});
      window.close();
    }catch{status.textContent="Reopen Recorder on the TradeSystem tab."}
  };
  let current,
    saved,
    busy = false;
  function display() {
    const approved = get("permission").checked;
    const { running, name, manual, automatic } = current;
    get("setup").hidden = running || !!saved;
    get("stop").hidden = !running && !saved;
    get("stop").textContent = saved
      ? "Turn off automatic capture"
      : "Stop this tab";
    get("pick").disabled = !approved;
    get("pick").hidden = !!name && !manual;
    get("watch").hidden = !name;
    get("watch").disabled = !approved || !name;
    get("auto").hidden = manual || !name;
    get("auto").disabled = !approved || !name || manual;
    get("autoHint").textContent = manual
      ? "A manually chosen label works only until reload."
      : !name
        ? "Choose the account label on the page to watch until reload."
        : "Resumes on this site after reload for the detected account only.";
    status.textContent =
      saved && !automatic
        ? "Automatic capture for " +
          saved.name +
          " on " +
          new URL(saved.origin).hostname +
          ". Open that site or reload."
        : running
          ? (automatic ? "Automatic · " : "") + current.status
          : name
            ? "Account · " + name
            : "Select one account or identify its label.";
  }
  async function refresh() {
      const result = await chrome.tabs.sendMessage(tab.id, "status");
    const { autoCapture } = await chrome.storage.local.get("autoCapture");
    if (busy) return;
    if (!current && !result.running && !autoCapture && !result.name) get("guide").open = true;
    if (result.running) get("guide").open = false;
    if (current?.name !== result.name || current?.running !== result.running)
      get("permission").checked = false;
    current = result;
    saved = autoCapture;
    display();
  }
  get("permission").onchange = display;
  const changed = () => {
    status.textContent = "Tab changed. Reopen this popup.";
  };
  for (const id of ["auto", "pick", "watch", "stop"])
    get(id).onclick = async () => {
      if (busy) return;
      busy = true;
      get("captureError").hidden = true;
      const name = current.name;
      try {
        if (id === "auto") {
          const granted = await chrome.permissions.request({
            origins: [origin + "/*"],
          });
          if (!granted)
            throw Error("Access declined. Choose Watch until reload instead.");
          const check = await chrome.tabs.sendMessage(tab.id, "status");
          if (!name || check.name !== name || check.manual)
            throw Error("Account changed. Reopen this popup.");
          if (
            !(await chrome.runtime.sendMessage({ capture: { origin, name } }))
          )
            throw Error("Could not save automatic capture. Reopen to retry.");
        } else if (id === "stop" && saved) {
          if (!(await chrome.runtime.sendMessage({ capture: "stop" })))
            throw Error(
              "Check site access and reopen to verify capture stopped.",
            );
        } else {
          await chrome.tabs.sendMessage(
            tab.id,
            id === "watch" ? { watch: name } : id,
          );
          if (id === "pick") window.close();
        }
        busy = false;
        await refresh();
      } catch (err) {
        get("captureError").textContent = err.message;
        get("captureError").hidden = false;
      } finally {
        busy = false;
      }
    };
  await refresh();
  setInterval(() => {
    if (!busy) refresh().catch(changed);
  }, 1500);
}
init().catch(
  () =>
    (document.querySelector("#status").textContent =
      "Unable to access this tab. Reload it and try again."),
);

// A saved connection can be resumed directly from the popup. Focus the
// existing watcher when it is already open instead of starting a second one.
floeFolder.read().then(record=>{
  if(!record)return;
  const button=document.getElementById("resume-imports");
  button.hidden=false;
  button.textContent="Resume imports · "+record.options.name;
  button.onclick=async()=>{
    const tabs=await chrome.runtime.getContexts?.({contextTypes:["TAB"]})||[];
    const existing=tabs.find(t=>t.documentUrl?.startsWith(chrome.runtime.getURL("review.html")) && t.tabId>=0);
    if(existing){
      await chrome.tabs.update(existing.tabId,{active:true,url:chrome.runtime.getURL("review.html#resume")});
      await chrome.windows.update(existing.windowId,{focused:true});
      return;
    }
    await chrome.tabs.create({url:chrome.runtime.getURL("review.html#resume")});
  };
}).catch(()=>{});
