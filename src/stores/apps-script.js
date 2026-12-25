// Storage backend: a Google Sheet through your own Apps Script web app (JSONP).
import { COLUMNS } from "../constants.js";
import { escapeFormula, rowsToTrades } from "../trade.js";

let callbackSeq = 0;

function jsonp(url, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const name = "tjcb_" + Date.now() + "_" + callbackSeq++,
      script = document.createElement("script"),
      cleanup = () => {
        clearTimeout(timer);
        delete window[name];
        script.remove();
      },
      timer = setTimeout(() => {
        cleanup();
        reject(new Error("Timeout"));
      }, timeoutMs);
    window[name] = (data) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("Script error"));
    };
    script.src = url + (url.includes("?") ? "&" : "?") + "callback=" + name;
    document.body.appendChild(script);
  });
}

// The shared key goes in the URL because JSONP cannot send headers. It is a revocable
// URL secret: it shows up in Google's logs, so change it in Script Properties if it leaks.
export const keyParam = (key) => (key ? "&key=" + encodeURIComponent(key) : "");

// The script refuses a KEY shorter than this, so the app asks for the same.
export const MIN_KEY_LENGTH = 24;

// A new random key, 32 characters of letters and digits, for the Generate button.
export function makeKey() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

// The script answers { status: "unauthorized" } when the key is missing or wrong, "weak_key" when KEY is too short,
// and "locked" for 15 minutes after 20 wrong keys.
export function checkAuth(res) {
  if (res && res.status === "unauthorized") {
    throw new Error("The Apps Script rejected the shared key. Check the key in Settings matches KEY in Script Properties.");
  }
  if (res && res.status === "weak_key") {
    throw new Error("KEY in Script Properties is shorter than " + MIN_KEY_LENGTH + " characters. Make a longer one (Generate in Settings), set it in both places, then deploy a new version.");
  }
  if (res && res.status === "locked") {
    throw new Error("The Apps Script is locked for 15 minutes after too many wrong keys. Try again later.");
  }
  return res;
}

export function appsScriptStore(scriptUrl, key = "") {
  const read = async () => checkAuth(await jsonp(scriptUrl + "?v=" + Date.now() + keyParam(key))),
    send = (action, data) => {
      const payload = encodeURIComponent(
        JSON.stringify({
          action,
          ...(Array.isArray(data)
            ? {
                row: data,
              }
            : data),
        }),
      );
      return jsonp(scriptUrl + "?payload=" + payload + "&v=" + Date.now() + keyParam(key)).then(checkAuth);
    };
  return {
    async ensureHeaders() {
      const rows = (await read()).values || [];
      if (!(rows.length > 0 && rows[0].length > 0 && rows[0][0] === "id")) {
        await send("setup", {
          headers: COLUMNS,
        });
      } else if (rows[0].length < COLUMNS.length) {
        // Older scripts don't know this action; the app then asks for the new script.
        const res = await send("headers", { headers: COLUMNS });
        if (res?.status !== "ok") this.outdated = true;
      }
    },
    async loadTrades() {
      return rowsToTrades((await read()).values || []);
    },
    append(trade) {
      return send(
        "append",
        COLUMNS.map((key) => escapeFormula(trade[key] ?? "")),
      );
    },
    async update(trade) {
      const res = await send(
        "update",
        COLUMNS.map((key) => escapeFormula(trade[key] ?? "")),
      );
      if (res && res.status === "not_found") {
        throw new Error("Trade not found in the sheet");
      }
      return res;
    },
    async remove(id) {
      const res = await send("delete", {
        id,
      });
      if (res?.status === "not_found") {
        throw new Error("Trade not found in the sheet");
      }
      if (res?.status !== "ok") {
        throw new Error(
          "Your Apps Script is out of date. Paste the new script and make a New deployment, or move to Google sign-in in Settings.",
        );
      }
      return res;
    },
  };
}
