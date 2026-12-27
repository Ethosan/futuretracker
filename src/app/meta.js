// Accounts, transactions and settings ("meta" records), kept beside the trades so phone and desktop see the same.
// Google sign-in: a "Meta" tab in the same spreadsheet. Apps Script: the script's meta actions (new script).
// Device: localStorage. Every journal also keeps a local copy so the app works offline; the newest edit wins.
import { googleFetcher } from "../google/sheets.js";
import { getToken, tokenExpired } from "../google/auth.js";
import { keyParam, checkAuth } from "../stores/apps-script.js";
import { cloudApi, cloudMeta } from "../stores/cloud.js";

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const TAB = "Meta";
const HEADER = ["id", "kind", "updatedAt", "deleted", "json"];

function googleMeta(spreadsheetId) {
  const api = googleFetcher(getToken, fetch, tokenExpired);
  const url = (range, suffix = "") =>
    `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(range)}${suffix}`;
  let ready = false;
  async function ensureTab() {
    if (ready) return;
    const info = await api(`${SHEETS_API}/${spreadsheetId}?fields=sheets.properties(title)`);
    if (!info.sheets.some((s) => s.properties.title === TAB)) {
      await api(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, {
        method: "POST",
        body: { requests: [{ addSheet: { properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } } }] },
      });
      await api(url(`${TAB}!A1`, "?valueInputOption=RAW"), { method: "PUT", body: { values: [HEADER] } });
    }
    ready = true;
  }
  return {
    kind: "google",
    async load() {
      await ensureTab();
      const rows = (await api(url(`${TAB}!A2:E`))).values || [];
      return rows.map(fromRow).filter(Boolean);
    },
    async save(records) {
      if (!records.length) return;
      await ensureTab();
      const ids = ((await api(url(`${TAB}!A:A`))).values || []).map((r) => r[0]);
      const updates = [];
      const appends = [];
      for (const rec of records) {
        const row = toRow(rec);
        const at = ids.indexOf(rec.id);
        if (at > 0) updates.push({ range: `${TAB}!A${at + 1}:E${at + 1}`, values: [row] });
        else appends.push(row);
      }
      if (updates.length)
        await api(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, {
          method: "POST",
          body: { valueInputOption: "RAW", data: updates },
        });
      if (appends.length)
        await api(url(`${TAB}!A1`, ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS"), {
          method: "POST",
          body: { values: appends },
        });
    },
  };
}

function scriptMeta(scriptUrl, key) {
  const call = (data) =>
    new Promise((resolve, reject) => {
      const name = "tjmeta_" + Date.now() + "_" + Math.random().toString(36).slice(2);
      const s = document.createElement("script");
      const timer = setTimeout(() => done(reject, new Error("Timeout")), 15000);
      function done(fn, v) {
        clearTimeout(timer);
        delete window[name];
        s.remove();
        fn(v);
      }
      window[name] = (res) => done(resolve, res);
      s.onerror = () => done(reject, new Error("Script error"));
      s.src = `${scriptUrl}?payload=${encodeURIComponent(JSON.stringify(data))}&v=${Date.now()}${keyParam(key)}&callback=${name}`;
      document.body.appendChild(s);
    }).then(checkAuth);
  const check = (res) => {
    if (!res || res.status !== "ok") throw Object.assign(new Error("OLD_SCRIPT"), { oldScript: true });
    return res;
  };
  return {
    kind: "sheet",
    async load() {
      const res = check(await call({ action: "metaLoad" }));
      return (res.rows || []).map(fromRow).filter(Boolean);
    },
    async save(records) {
      // JSONP goes in the URL, so send a few records at a time.
      for (let i = 0; i < records.length; i += 5)
        check(await call({ action: "metaPut", rows: records.slice(i, i + 5).map(toRow) }));
    },
  };
}

function toRow(rec) {
  return [rec.id, rec.kind, rec.updatedAt || "", rec.deleted ? "1" : "", JSON.stringify(rec)];
}

function fromRow(row) {
  try {
    const rec = JSON.parse(row[4]);
    if (!rec || !rec.id) return null;
    return { ...rec, updatedAt: row[2] || rec.updatedAt || "", deleted: row[3] === "1" || !!rec.deleted };
  } catch {
    return null;
  }
}

// One journal's meta records, cached on this device and synced to the remote when there is one.
export function metaStore({ cfg, mode, demo, journalKey }) {
  const cacheKey = "tj_meta_" + journalKey;
  const dirtyKey = "tj_meta_dirty_" + journalKey;
  const mem = new Map();
  const read = (k, fb) => {
    if (demo) return mem.has(k) ? JSON.parse(JSON.stringify(mem.get(k))) : fb;
    try {
      return JSON.parse(localStorage.getItem(k)) ?? fb;
    } catch {
      return fb;
    }
  };
  const write = (k, v) => (demo ? mem.set(k, JSON.parse(JSON.stringify(v))) : localStorage.setItem(k, JSON.stringify(v)));
  const remote = demo
    ? null
    : mode === "google"
      ? googleMeta(cfg.spreadsheetId)
      : mode === "sheet"
        ? scriptMeta(cfg.scriptUrl, cfg.scriptKey)
        : mode === "cloud"
          ? cloudMeta(cloudApi({ getToken, onExpired: tokenExpired }))
          : null;
  let status = remote ? "idle" : "device";

  const all = () => read(cacheKey, []);
  function merge(records, incoming) {
    const map = new Map(records.map((r) => [r.id, r]));
    for (const rec of incoming) {
      const have = map.get(rec.id);
      if (!have || (rec.updatedAt || "") > (have.updatedAt || "")) map.set(rec.id, rec);
    }
    return [...map.values()];
  }

  return {
    get status() {
      return status;
    },
    records: () => all().filter((r) => !r.deleted),
    everything: () => all(),
    pending: () => read(dirtyKey, []).length,
    // Pushes local edits first, then pulls everything, so an offline edit is not overwritten.
    async sync() {
      if (!remote) return all();
      try {
        await this.flush();
        const incoming = await remote.load();
        const merged = merge(all(), incoming);
        write(cacheKey, merged);
        status = "synced";
        return merged;
      } catch (e) {
        status = e.oldScript ? "old-script" : navigator.onLine === false ? "offline" : "error";
        if (!e.oldScript && !String(e.message).includes("fetch")) console.warn(e);
        return all();
      }
    },
    async flush() {
      if (!remote) return;
      const ids = new Set(read(dirtyKey, []));
      if (!ids.size) return;
      const recs = all().filter((r) => ids.has(r.id));
      await remote.save(recs);
      const left = read(dirtyKey, []).filter((id) => !ids.has(id));
      write(dirtyKey, left);
    },
    async put(recs) {
      const now = new Date().toISOString();
      const list = (Array.isArray(recs) ? recs : [recs]).map((r) => ({ ...r, updatedAt: now }));
      write(cacheKey, merge(all(), list));
      if (remote) {
        write(dirtyKey, [...new Set([...read(dirtyKey, []), ...list.map((r) => r.id)])]);
        try {
          await this.flush();
          status = "synced";
        } catch (e) {
          status = e.oldScript ? "old-script" : "offline";
        }
      }
      return list;
    },
    remove(rec) {
      return this.put({ ...rec, deleted: true });
    },
    // Replace everything (import from a backup). Kept as normal edits so they sync.
    async replaceAll(recs) {
      const gone = all().filter((r) => !recs.some((x) => x.id === r.id)).map((r) => ({ ...r, deleted: true }));
      return this.put([...recs, ...gone]);
    },
  };
}
