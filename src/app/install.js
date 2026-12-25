// Add to home screen: Chrome and Edge offer an install prompt; iPhone and iPad need Share, then Add to Home Screen.
let deferred = null;
const listeners = new Set();
export const onInstallChange = (fn) => listeners.add(fn);

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  listeners.forEach((fn) => fn());
});
addEventListener("appinstalled", () => {
  deferred = null;
  listeners.forEach((fn) => fn());
});

export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

// "prompt" when the browser can install it with a tap, "ios" when it takes the Share menu, null when nothing to offer.
export function installMode() {
  if (isInstalled()) return null;
  if (deferred) return "prompt";
  if (isIOS()) return "ios";
  return null;
}

export async function install() {
  if (!deferred) return false;
  deferred.prompt();
  const { outcome } = await deferred.userChoice.catch(() => ({ outcome: "dismissed" }));
  deferred = null;
  listeners.forEach((fn) => fn());
  return outcome === "accepted";
}

const KEY = "tj2_install_hidden";
export const installHidden = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
export const hideInstall = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {}
};
