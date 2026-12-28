// Sync for the cloud journal, written against D1's API (prepare, bind, all, batch) so it can be
// tested with any database that offers the same calls. Every statement is scoped to one user_id.

export const MAX_CHANGES = 500; // per request; the app sends bigger moves in pages
export const MAX_ITEM_BYTES = 200_000; // one trade or record, screenshots excluded
export const PAGE_ITEMS = 1000; // items per answer; `more` says to ask again with the cursor
// One person's whole cloud journal, so a single account can't fill the database. A big journal
// (years of trades, accounts, notes and logos) is a few MB; these leave plenty of room.
export const MAX_USER_ITEMS = 50_000;
export const MAX_USER_BYTES = 50_000_000;
const KIND = /^[a-z][a-z0-9_]{0,31}$/;
const ID = /^[A-Za-z0-9_.:-]{1,128}$/;

export class SyncError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// changes: [{ id, kind, data, deleted }]. Returns { now, items, more, cursor }: items changed after
// `since`, oldest first, a page at a time. To read on, send the same `since` with `after: cursor`.
export async function sync(db, userId, body, now = Date.now(), { maxItems = MAX_USER_ITEMS, maxBytes = MAX_USER_BYTES } = {}) {
  if (!userId) throw new SyncError(401, "Sign in first.");
  const since = Number.isFinite(body?.since) && body.since >= 0 ? Math.floor(body.since) : 0;
  // Cursor: the last item of the previous page, as [updated_at, id], since one write stamps many items alike.
  const after = Array.isArray(body?.after) && Number.isFinite(body.after[0]) && ID.test(String(body.after[1])) ? [Math.floor(body.after[0]), String(body.after[1])] : null;
  const changes = Array.isArray(body?.changes) ? body.changes : [];
  if (changes.length > MAX_CHANGES) throw new SyncError(413, `Send at most ${MAX_CHANGES} changes at a time.`);

  const rows = changes.map((c) => {
    if (!c || typeof c !== "object" || typeof c.id !== "string" || typeof c.kind !== "string" || !ID.test(c.id) || !KIND.test(c.kind))
      throw new SyncError(400, "Each change needs a valid id and kind.");
    const deleted = c.deleted ? 1 : 0;
    const data = deleted ? "{}" : JSON.stringify(c.data ?? {});
    if (data.length > MAX_ITEM_BYTES) throw new SyncError(413, `Item ${c.id} is too large.`);
    return { id: c.id, kind: c.kind, data, deleted };
  });

  // Quota: counted before writing, as if every incoming item were new, so the check can't be
  // dodged by splitting a big upload over many requests. Deletions always go through.
  const adding = rows.filter((r) => !r.deleted);
  if (adding.length) {
    const { results: [have] } = await db
      .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)), 0) AS bytes FROM items WHERE user_id = ?1 AND deleted = 0")
      .bind(userId)
      .all();
    const bytes = adding.reduce((sum, r) => sum + r.data.length, 0);
    if (Number(have.n) + adding.length > maxItems || Number(have.bytes) + bytes > maxBytes)
      throw new SyncError(507, "Your cloud journal is full. Delete trades you no longer need, or export a backup and start a new journal.");
  }

  const writes = rows.map(({ id, kind, data, deleted }) => {
    return db
      .prepare(
        `INSERT INTO items (user_id, id, kind, data, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (user_id, id) DO UPDATE SET kind = excluded.kind, data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted`,
      )
      .bind(userId, id, kind, data, now, deleted);
  });
  if (writes.length) await db.batch(writes);

  // Everything that changed since the last sync, other devices' edits included; this request's own
  // writes come back too, stamped with the server time, so the device can keep one clock.
  const { results } = after
    ? await db
        .prepare("SELECT id, kind, data, updated_at, deleted FROM items WHERE user_id = ?1 AND updated_at > ?2 AND (updated_at > ?3 OR (updated_at = ?3 AND id > ?4)) ORDER BY updated_at, id LIMIT ?5")
        .bind(userId, since, after[0], after[1], PAGE_ITEMS + 1)
        .all()
    : await db
        .prepare("SELECT id, kind, data, updated_at, deleted FROM items WHERE user_id = ?1 AND updated_at > ?2 ORDER BY updated_at, id LIMIT ?3")
        .bind(userId, since, PAGE_ITEMS + 1)
        .all();
  const more = results.length > PAGE_ITEMS;
  const page = more ? results.slice(0, PAGE_ITEMS) : results;
  const last = page[page.length - 1];
  return {
    now,
    more,
    cursor: more ? [last.updated_at, last.id] : null,
    items: page.map((r) => ({ id: r.id, kind: r.kind, data: r.deleted ? null : JSON.parse(r.data), updatedAt: r.updated_at, deleted: !!r.deleted })),
  };
}
