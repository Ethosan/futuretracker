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

  function account(fallback = "") {
    const options = label
      ? [label]
      : Array.from(
          document.querySelectorAll(
            'select[aria-label*="account" i], [data-active-account], [role=combobox][aria-label*="account" i]',
          ),
        ).filter(visible);
    if (!options.length) return fallback;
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
    let unsupported = 0;
    // Explorer uses selectable rows instead of the legacy Date / Time table.
    for (const el of document.querySelectorAll(
      'button, [role="button"], [role="row"], tr, [data-trade-id]',
    )) {
      if (!visible(el) || !el.innerText || !/Exit\s*\d\d:/i.test(el.innerText))
        continue;
      if (
        el.querySelector?.(
          'button, [role="button"], [role="row"], tr, [data-trade-id]',
        ) &&
        Array.from(
          el.querySelectorAll(
            'button, [role="button"], [role="row"], tr, [data-trade-id]',
          ),
        ).some((child) => /Exit\s*\d\d:/i.test(child.innerText))
      )
        continue;
      const parsed = globalThis.parseTradeExplorer(el.innerText);
      if (parsed.length !== 1) {
        unsupported++;
        continue;
      }
      const name = accountName(el.dataset.accountId || selected);
      if (!name) {
        missing++;
        continue;
      }
      const row = { ...parsed[0], name };
      if (!el.dataset.accountId) {
        const key = JSON.stringify(parsed[0]);
        if (knownOwners.has(key) && knownOwners.get(key) !== name) {
          missing++;
          continue;
        }
        knownOwners.set(key, name);
      }
      rows.push(row);
    }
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
    return { rows, missing, selected, unsupported };
  }

  // Resolve identity without parsing financial data during setup.
  function detectedAccount() {
    const selected = account(null);
    if (selected === "") return "";
    const names = new Set();
    if (selected) names.add(selected);
    for (const row of document.querySelectorAll("[data-account-id]")) {
      if (!visible(row)) continue;
      const name = accountName(row.dataset.accountId);
      if (!name) return "";
      names.add(name);
    }
    for (const table of document.querySelectorAll("table")) {
      if (!visible(table)) continue;
      const headings = Array.from(table.querySelectorAll("thead th"), (el) =>
        clean(el.innerText).toLowerCase(),
      );
      if (!headings.includes("symbol")) continue;
      const owner = headings.findIndex((h) => h === "account" || h === "account id");
      if (owner < 0) continue;
      for (const row of table.querySelectorAll("tbody tr")) {
        if (!visible(row) || !row.cells[owner]) continue;
        const name = accountName(row.cells[owner].innerText);
        if (!name) return "";
        names.add(name);
      }
    }
    return names.size === 1 ? [...names][0] : "";
  }

  let automatic = "",
    pinned = "";
  async function scan() {
    if (pinned && detectedAccount() !== pinned) {
      status = "Paused · Open only " + pinned + " to resume.";
      previous = null;
      initial = true;
      return;
    }
    const { rows, missing, selected, unsupported } = read();
    if (pinned && rows.some((row) => row.name !== pinned)) {
      status = "Paused · Rows must belong to " + pinned + ".";
      previous = null;
      return;
    }
    const signature = JSON.stringify(rows);
    if (signature !== previous) {
      previous = signature;
      stable = Date.now();
      return;
    }
    if (Date.now() - stable < 1200) return;
    status = rows.length
      ? "Watching " +
        rows.length +
        " closes / " +
        [...new Set(rows.map((r) => r.name))].join(", ")
      : (selected ? selected + " · " : "") +
        "Open Trades or Trade Explorer. Calendar totals cannot sync.";
    if (missing) status = missing + " unassigned. Use Identify account label.";
    if (unsupported) status += " / " + unsupported + " unreadable rows";
    const batch = {},
      counts = new Map();
    for (const row of rows) {
      const value = JSON.stringify(row);
      const group = row.day
        ? JSON.stringify([
            row.name,
            row.day,
            row.time.slice(0, 5),
            row.symbol,
            row.side,
            row.qty,
            row.pnl,
          ])
        : value;
      const n = (counts.get(group) || 0) + 1;
      counts.set(group, n);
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
  function stop() {
    clearInterval(timer);
    timer = null;
    pinned = automatic = "";
    document.removeEventListener("click", pick, true);
    status = "Stopped";
  }

  function start(name, persist) {
    stop();
    pinned = name;
    if (persist) automatic = name;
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

  function restore(config) {
    if (
      config?.origin === location.origin &&
      accountName(config.name) === config.name &&
      config.name
    ) {
      label = null;
      start(config.name, true);
    } else if (automatic) stop();
  }
  let changed = false;
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area === "local" && changes.autoCapture) {
      changed = true;
      restore(changes.autoCapture.newValue);
    }
  });
  chrome.storage.local.get?.("autoCapture").then(({ autoCapture }) => {
    if (!changed && autoCapture) restore(autoCapture);
  });

  chrome.runtime.onMessage.addListener((action, sender, respond) => {
    if (action === "stop") stop();
    if (action === "pick" && !timer)
      document.addEventListener("click", pick, { capture: true, once: true });
    if (action?.watch && !timer && action.watch === detectedAccount())
      start(action.watch, false);
    if (
      action === "status" ||
      action === "pick" ||
      action === "stop" ||
      action?.watch
    ) {
      respond({
        status,
        running: timer != null,
        automatic,
        name: detectedAccount(),
        manual: !!label,
      });
    }
  });
})();
