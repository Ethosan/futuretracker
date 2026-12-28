// Floe cloud: trades and records kept in Floe's own database (Cloudflare D1) through /api/sync,
// signed in with the same Google account. The app keeps its usual on-device copy and outbox
// (offlineStore and the meta cache), so it still works with no signal.
import { normalizeTrade, pickColumns } from "../trade.js";
import { NeedsSignIn } from "../google/sheets.js";
import { NetworkError } from "./offline.js";

const PAGE = 400; // under the server's 500-change limit
const PAGE_BYTES = 4_000_000; // half the server's 8 MB request limit, for pages heavy with logos

// Splits changes into pages the server accepts: at most PAGE changes and about PAGE_BYTES each.
export function pageChanges(changes, max = PAGE, maxBytes = PAGE_BYTES) {
  const pages = [];
  let page = [], bytes = 0;
  for (const c of changes) {
    const size = JSON.stringify(c).length;
    if (page.length && (page.length >= max || bytes + size > maxBytes)) pages.push(page), (page = []), (bytes = 0);
    page.push(c);
    bytes += size;
  }
  if (page.length || !pages.length) pages.push(page);
  return pages;
}

// Floe cloud runs only where Floe's server code does: floejournal.com and Cloudflare's own
// addresses, plus a local test server. The older Netlify address has no server, so it isn't offered there.
export function cloudAvailable(host = typeof location !== "undefined" ? location.hostname : "") {
  return host === "floejournal.com" || host.endsWith(".pages.dev") || host === "localhost" || host === "127.0.0.1";
}
export const CLOUD_HOME = "https://floejournal.com/";

export function cloudApi({ getToken, onExpired = () => {}, fetch: fetchFn = (...a) => fetch(...a), endpoint = "/api/sync" }) {
  async function call(body, retry = true) {
    const token = await getToken({ interactive: false });
    // A dropped connection, a server hiccup (5xx, 429) or an answer that isn't Floe's JSON (an old
    // address, a captive Wi-Fi page) is a NetworkError, so the outbox keeps the change for later.
    const res = await fetchFn(endpoint, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) }).catch(() => {
      throw new NetworkError();
    });
    if (res.status === 401) {
      onExpired();
      if (retry) return call(body, false);
      throw new NeedsSignIn();
    }
    if (res.status >= 500 || res.status === 429 || res.status === 404) throw new NetworkError();
    let out;
    try {
      out = await res.json();
    } catch {
      throw new NetworkError();
    }
    if (!out || typeof out !== "object") throw new NetworkError();
    if (!res.ok) throw new Error(out.error || "Floe cloud refused that change.");
    return out;
  }
  return {
    // Sends changes in pages; returns every item that changed since `since`.
    async sync(changes = [], since = 0) {
      let last = { now: 0, items: [] };
      for (const p of pageChanges(changes)) last = await call({ since, changes: p });
      // Read on while the server says there's more, so every item comes back.
      const items = [...(last.items || [])];
      for (let guard = 0; last.more && last.cursor && guard < 1000; guard++) {
        last = await call({ since, after: last.cursor, changes: [] });
        items.push(...(last.items || []));
      }
      return { now: last.now, items };
    },
  };
}

// The trade store: same calls as the Google Sheet store, so offlineStore can wrap it.
export function cloudStore(api) {
  const put = (trades) => api.sync(trades.map((t) => ({ id: String(t.id), kind: "trade", data: pickColumns(t) })));
  return {
    kind: "cloud",
    async ensureHeaders() {},
    async loadTrades() {
      const { items } = await api.sync([], 0);
      return items.filter((i) => i.kind === "trade" && !i.deleted && i.data).map((i) => normalizeTrade(i.data));
    },
    append(trade) {
      return put([trade]);
    },
    appendMany(trades) {
      return put(trades);
    },
    update(trade) {
      return put([trade]);
    },
    remove(id) {
      return api.sync([{ id: String(id), kind: "trade", deleted: true }]);
    },
  };
}

// Accounts, payouts, plans, notes, habits, logos and settings, for the meta store.
export function cloudMeta(api) {
  return {
    kind: "cloud",
    async load() {
      const { items } = await api.sync([], 0);
      return items
        .filter((i) => i.kind !== "trade")
        .map((i) => (i.deleted ? { id: i.id, kind: i.kind, deleted: true, updatedAt: new Date(i.updatedAt).toISOString() } : { ...i.data, id: i.id, kind: i.kind }));
    },
    async save(records) {
      await api.sync(records.map((r) => ({ id: String(r.id), kind: String(r.kind), data: r, deleted: !!r.deleted })));
    },
  };
}
