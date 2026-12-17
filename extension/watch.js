(() => {
  if (globalThis.futureTrackerWatching) return;
  globalThis.futureTrackerWatching = true;
  const seen = new Set();
  const visible = (el) => !!el?.getClientRects().length;
  const clean = (s) => s?.replace(/\s+/g, " ").trim() || "";
  let timer,
    label,
    previous,
    stable,
    status = "Stopped",
    initial = true;
  const knownOwners = new Map();

  function accountName(s) {
    const label = clean(s).replace(/^Account\s*:\s*/i, "");
    if (/^(all|combined|multiple|select|choose)\b/i.test(label)) return "";
    const name = label.replace(/^[\w .#()·/-]+\|\s*([\w-]{6,64})$/, "$1");
    return /^[\w][\w .#()/-]{0,63}$/.test(name) &&
      !/^(?:all|accounts?|live|prop|demo)$/i.test(name)
      ? name
      : "";
  }

  function account() {
    const options = label
      ? [label]
      : Array.from(
          document.querySelectorAll(
            'select[aria-label*="account" i], [data-active-account], [role=combobox][aria-label*="account" i]',
          ),
        ).filter(visible);
    if (options.length !== 1 || !visible(options[0])) return "";
    const el = options[0];
    if (
      !el.dataset.activeAccount &&
      !el.selectedOptions &&
      el.children?.length
    ) {
      const labels = [...el.children]
        .map((c) => clean(c.innerText))
        .filter((t) => t.includes("|"));
      if (
        labels.length > 1 ||
        /^(all|combined|multiple)\b/i.test(clean(el.innerText))
      )
        return "";
      if (labels.length === 1) return accountName(labels[0]);
    }
    return accountName(
      el.dataset.activeAccount ||
        el.selectedOptions?.[0]?.innerText ||
        el.innerText,
    );
  }

  function pick(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    label = e.target.closest("select") || e.target;
    status = account()
      ? "Selected " + account() + ". Start watching."
      : "Choose one unmasked account label.";
    alert("FutureTracker · " + status);
  }

  function read() {
    const rows = [];
    let missing = 0;
    const selected = account();
    for (const table of document.querySelectorAll("table")) {
      if (!visible(table)) continue;
      const headings = Array.from(table.querySelectorAll("thead th"), (el) =>
        clean(el.innerText).toLowerCase(),
      );
      const index = (...names) => headings.findIndex((h) => names.includes(h));
      const columns = [
        index("date / time", "date/time", "exit time", "date"),
        index("symbol"),
        index("dir", "direction"),
        index("p&l", "net p&l"),
      ];
      if (columns.includes(-1)) continue;
      for (const tr of table.querySelectorAll("tbody tr")) {
        if (!visible(tr)) continue;
        const cell = (i) => clean(tr.cells[i]?.innerText);
        const [time, symbol, side, pnl] = columns.map(cell);
        const owner = index("account", "account id");
        const name = accountName(
          owner >= 0 ? cell(owner) : tr.dataset.accountId || selected,
        );
        const instrument = symbol.match(/^([A-Z0-9!:.]+)\s+(\d+)\s*qty$/i);
        if (
          !instrument ||
          !/^(long|short)$/i.test(side) ||
          !/^Exit\s/i.test(time) ||
          !/^[+-]?\$?[\d,]+(?:\.\d+)?$/.test(pnl)
        )
          continue;
        if (!name) {
          missing++;
          continue;
        }
        const row = {
          name,
          time,
          symbol: instrument[1],
          qty: +instrument[2],
          side,
          pnl: Number(pnl.replace(/[$,]/g, "")),
          sourceId: tr.dataset.tradeId || "",
        };
        // A picker often updates before its table. Never reassign stale rows.
        if (owner < 0 && !tr.dataset.accountId) {
          const key = JSON.stringify({ ...row, name: "" });
          if (knownOwners.has(key) && knownOwners.get(key) !== name) {
            missing++;
            continue;
          }
          knownOwners.set(key, name);
        }
        rows.push(row);
      }
    }
    return { rows, missing, selected };
  }

  async function scan() {
    const { rows, missing, selected } = read();
    const signature = JSON.stringify(rows);
    if (signature !== previous) {
      previous = signature;
      stable = Date.now();
      return;
    }
    if (Date.now() - stable < 1200) return;
    status = rows.length
      ? "Watching " + [...new Set(rows.map((r) => r.name))].join(", ")
      : (selected ? selected + " · " : "") + "Waiting for closed trades";
    if (missing) status += " · " + missing + " uncertain accounts skipped";
    const batch = {},
      counts = new Map();
    for (const row of rows) {
      const value = JSON.stringify(row);
      const n = (counts.get(value) || 0) + 1;
      counts.set(value, n);
      const key = value + n;
      if (!seen.has(key))
        batch[key] = { ...row, n, observed: Date.now(), initial };
    }
    if (Object.keys(batch).length) {
      await chrome.storage.local.set(batch);
      Object.keys(batch).forEach((key) => seen.add(key));
      initial = false;
    }
  }
  chrome.runtime.onMessage.addListener((action, sender, respond) => {
    if (action !== "status") {
      clearInterval(timer);
      document.removeEventListener("click", pick, true);
      status = "Stopped";
      if (action === "pick")
        document.addEventListener("click", pick, { capture: true, once: true });
      if (action === "watch") {
        initial = true;
        previous = null;
        status = "Checking account and closed trades…";
        timer = setInterval(
          () =>
            scan().catch(
              () => (status = "Capture failed. Check extension storage."),
            ),
          750,
        );
      }
    }
    respond(status);
  });
})();
