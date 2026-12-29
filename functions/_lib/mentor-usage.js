// Charge before the provider call, including failed attempts. One atomic SQLite
// statement covers all isolates. No journal identifiers or chat bodies are stored.
export async function reserve(db, user, now = Date.now()) {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode("floe:mentor:v1:"+user));
  const subject = Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
  const cutoff = now - 86400000;
  const [,write] = await db.batch([
    db.prepare("DELETE FROM mentor_usage WHERE called_at <= ?").bind(cutoff),
    db.prepare(`INSERT INTO mentor_usage(subject,called_at)
      SELECT ?1, ?2 WHERE
      (SELECT count(*) FROM mentor_usage WHERE called_at > ?3) < 300
      AND (SELECT count(*) FROM mentor_usage WHERE subject=?1 AND called_at > ?3) < 30
      AND (SELECT count(*) FROM mentor_usage WHERE subject=?1 AND called_at > ?4) < 5`)
      .bind(subject,now,cutoff,now-60000)
  ]);
  return write.meta.changes === 1;
}
