// Advance only after the public Chrome Web Store listing shows the new release.
export const publishedRecorder = "0.13.0";
export const recorderStore = "https://chromewebstore.google.com/detail/floe-recorder-trading-jou/cjbkgacljfcpincgbaflipghafoiadkm";

export function recorderUpdate(version) {
  if (!/^\d+(?:\.\d+){0,3}$/.test(version)) return false;
  const installed = version.split(".").map(Number);
  for (const [i, part] of publishedRecorder.split(".").entries()) {
    const diff = Number(part) - (installed[i] ?? 0);
    if (diff) return diff > 0;
  }
  return false;
}
