// Sync for the cloud journal, written against D1's API (prepare, bind, all, batch) so it can be
// tested with any database that offers the same calls. Every statement is scoped to one user_id.

export const MAX_CHANGES = 500; // per request; the app sends bigger moves in pages
export const MAX_ITEM_BYTES = 200_000; // one trade or record, screenshots excluded
const KIND = /^[a-z][a-z0-9_]{0,31}$/;
const ID = /^[A-Za-z0-9_.:-]{1,128}$/;

export class SyncError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// changes: [{ id, kind, data, deleted }]. Returns { now, items } where items changed after `since`.
export async function sync(db, userId, body, now = Date.now()) {
  if (!userId) throw new SyncError(401, "Sign in first.");
  const since = Number.isFinite(body?.since) && body.since >= 0 ? Math.floor(body.since) : 0;
  const changes = Array.isArray(body?.changes) ? body.changes : [];
  if (changes.length > MAX_CHANGES) throw new SyncError(413, `Send at most ${MAX_CHANGES} changes at a time.`);

  const writes = changes.map((c) => {
    if (!c || !ID.test(String(c.id)) || !KIND.test(String(c.kind))) throw new SyncError(400, "Each change needs a valid id and kind.");
    const deleted = c.deleted ? 1 : 0;
    const data = deleted ? "{}" : JSON.stringify(c.data ?? {});
    if (data.length > MAX_ITEM_BYTES) throw new SyncError(413, `Item ${c.id} is too large.`);
    return db
      .prepare(
        `INSERT INTO items (user_id, id, kind, data, updated_at, deleted) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT (user_id, id) DO UPDATE SET kind = excluded.kind, data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted`,
      )
      .bind(userId, String(c.id), String(c.kind), data, now, deleted);
  });
  if (writes.length) await db.batch(writes);

  // Everything that changed since the last sync, other devices' edits included; this request's own
  // writes come back too, stamped with the server time, so the device can keep one clock.
  const { results } = await db
    .prepare("SELECT id, kind, data, updated_at, deleted FROM items WHERE user_id = ?1 AND updated_at > ?2 ORDER BY updated_at LIMIT 5000")
    .bind(userId, since)
    .all();
  return {
    now,
    items: results.map((r) => ({ id: r.id, kind: r.kind, data: r.deleted ? null : JSON.parse(r.data), updatedAt: r.updated_at, deleted: !!r.deleted })),
  };
}
