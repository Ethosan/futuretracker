// POST /api/sync: send changes, get back everything that changed since your last sync.
// Needs the D1 database bound to this Pages project as DB.
import { sync, SyncError } from "../_lib/sync-core.js";
import { userFromRequest } from "../_lib/auth.js";

// The app sends at most 400 changes a request; this is far above any real page of them.
export const MAX_BODY_BYTES = 8_000_000;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "The cloud journal isn't set up on this site yet." }, 503);
  if (!(request.headers.get("Content-Type") || "").includes("application/json")) return json({ error: "Send JSON." }, 415);
  try {
    const userId = await userFromRequest(request, env);
    if (!userId) return json({ error: "Sign in with Google again." }, 401);
    if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) return json({ error: "That's too much to send at once." }, 413);
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json({ error: "That's too much to send at once." }, 413);
    let body = null;
    try { body = JSON.parse(text); } catch {}
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Send JSON." }, 400);
    return json(await sync(env.DB, userId, body));
  } catch (e) {
    if (e instanceof SyncError) return json({ error: e.message }, e.status);
    return json({ error: "Something went wrong saving to the cloud." }, 500);
  }
}

export const onRequest = () => json({ error: "Use POST." }, 405);
