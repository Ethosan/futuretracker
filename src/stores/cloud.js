// Floe cloud: trades and records kept in Floe's own database (Cloudflare D1) through /api/sync,
// signed in with the same Google account. The app keeps its usual on-device copy and outbox
// (offlineStore and the meta cache), so it still works with no signal.
import { normalizeTrade, pickColumns } from "../trade.js";
import { NeedsSignIn } from "../google/sheets.js";

const PAGE = 400; // under the server's 500-change limit

export function cloudApi({ getToken, onExpired = () => {}, fetch: fetchFn = (...a) => fetch(...a), endpoint = "/api/sync" }) {
  async function call(body, retry = true) {
    const token = await getToken({ interactive: false });
    const res = await fetchFn(endpoint, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
    if (res.status === 401) {
      onExpired();
      if (retry) return call(body, false);
      throw new NeedsSignIn();
    }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || "Floe cloud didn't answer. Try again.");
    return out;
  }
  return {
    // Sends changes in pages; returns every item that changed since `since`.
    async sync(changes = [], since = 0) {
      let last = { now: 0, items: [] };
      const pages = [];
      for (let i = 0; i < changes.length; i += PAGE) pages.push(changes.slice(i, i + PAGE));
      if (!pages.length) pages.push([]);
      for (const p of pages) last = await call({ since, changes: p });
      return last;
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
