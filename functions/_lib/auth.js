// Who is calling: the Google sign-in Floe already uses. The app sends its Google access token,
// Google confirms it was issued to Floe's client ID, and the Google account id becomes the user id.
export const DEFAULT_CLIENT_ID = "827053407069-8kqvukftrtufd4q7scst7bonnuo08qan.apps.googleusercontent.com";

const cache = new Map(); // token -> { userId, exp } for this worker's lifetime

export async function userFromRequest(request, env, fetchImpl = fetch) {
  const m = /^Bearer\s+([A-Za-z0-9._\-~+/]+=*)$/.exec(request.headers.get("Authorization") || "");
  if (!m) return null;
  const token = m[1];
  const hit = cache.get(token);
  if (hit && hit.exp > Date.now()) return hit.userId;
  const res = await fetchImpl("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(token));
  if (!res.ok) return null;
  const info = await res.json();
  const clientId = env?.GOOGLE_CLIENT_ID || DEFAULT_CLIENT_ID;
  if (info.aud !== clientId && info.azp !== clientId) return null;
  if (!info.sub || !(Number(info.exp) * 1000 > Date.now())) return null;
  const userId = "g:" + info.sub;
  if (cache.size > 5000) cache.clear();
  cache.set(token, { userId, exp: Math.min(Number(info.exp) * 1000, Date.now() + 30 * 60_000) });
  return userId;
}
