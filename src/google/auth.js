// Google sign-in (Google Identity Services token client) for Sheets and Drive.
import { GOOGLE_SCOPES } from "../constants.js";
import { NeedsSignIn } from "./sheets.js";

// OAuth web client ID (not a secret). Set VITE_GOOGLE_CLIENT_ID to use another one.
const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  "827053407069-8kqvukftrtufd4q7scst7bonnuo08qan.apps.googleusercontent.com";

const TOKEN_KEY = "tj_gtoken";

// Kept for this browser, so a new tab (one the extension opens, say) is already signed in.
let token = null;
let tabOnly = false;

// Read again each time: another tab may have signed in or out since.
function savedToken() {
  if (tabOnly) return token;
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY));
  } catch {
    return token;
  }
}

function saveToken(next) {
  token = next;
  try {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: this tab stays signed in until it closes.
    tabOnly = true;
  }
}

// Tabs signed in before this change kept it to themselves.
try {
  const old = JSON.parse(sessionStorage.getItem(TOKEN_KEY));
  sessionStorage.removeItem(TOKEN_KEY);
  if (old && !savedToken()) saveToken(old);
} catch {}

let tokenClient = null;

let pendingToken = null;

let pendingRequest = null;

let gsiLoading = null;

export function loadGsi() {
  return (gsiLoading ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      gsiLoading = null;
      reject(new Error("Couldn't load Google sign-in."));
    };
    document.head.appendChild(script);
  }));
}

function tokenValid() {
  token = savedToken();
  return token && Date.now() < token.expires - 60000;
}

function clearToken() {
  token = null;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

function signInNeeded() {
  dispatchEvent(new Event("tj:needs-signin"));
  return new NeedsSignIn();
}

export async function getToken({
  interactive = navigator.userActivation?.isActive ?? true,
} = {}) {
  if (tokenValid()) {
    return token.value;
  }
  if (!interactive) {
    throw signInNeeded();
  }
  await loadGsi();
  tokenClient ||= window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: GOOGLE_SCOPES,
    callback: (res) => pendingRequest?.done(res),
    error_callback: () => pendingRequest?.fail(),
  });
  pendingToken ||= new Promise((resolve, reject) => {
    pendingRequest = {
      done(res) {
        pendingToken = pendingRequest = null;
        if (res.error) {
          reject(signInNeeded());
          return;
        }
        saveToken({
          value: res.access_token,
          expires: Date.now() + Number(res.expires_in) * 1000,
        });
        resolve(token.value);
      },
      fail() {
        pendingToken = pendingRequest = null;
        reject(signInNeeded());
      },
    };
    tokenClient.requestAccessToken({
      prompt: "",
    });
  });
  return pendingToken;
}

export function tokenExpired() {
  // Don't drop a newer sign-in made in another tab.
  if (savedToken()?.value === token?.value) clearToken();
  signInNeeded();
}

export function signOut() {
  token = savedToken();
  if (token && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token.value, () => {});
  }
  clearToken();
}
