// Links the browser extension opens: past trades, its setup page, and a plan drawn on the chart.
import { imageDb } from "../screenshots.js";

// "?connect=" opens the TradeSystem page here and is then dropped, so a reload doesn't jump back to it.
// "?draft=" stays until the plan arrives: the extension reads the key from this page's address.
export function extensionLink(href) {
  const url = new URL(href);
  if (!["history", "extension"].includes(url.searchParams.get("connect"))) return null;
  url.searchParams.delete("connect");
  url.hash = "#connections/TradeSystem";
  return url.pathname + url.search + url.hash;
}

// The chart panel sends text for every field. Blank or odd values are left out of the form.
export function planFill(plan) {
  const price = (v) => (Number(v) > 0 ? String(v) : "");
  return {
    instrument: /^[A-Z0-9]{1,6}$/.test(plan.instrument) ? plan.instrument : "",
    contracts: price(plan.contracts),
    dir: ["Long", "Short"].includes(plan.dir) ? plan.dir : "",
    entry: price(plan.entry),
    exit: price(plan.exit),
    stop: price(plan.stop),
    target: price(plan.target),
    note: "Filled in from your chart. Check each number before you save.",
  };
}

async function keepShot(shot) {
  const bytes = Uint8Array.from(atob(shot.split(",")[1]), (c) => c.charCodeAt(0));
  const id = crypto.randomUUID();
  await imageDb().set(id, new Blob([bytes], { type: "image/jpeg" }));
  return "device:" + id;
}

export function receiveChartDraft({ open, toast }) {
  const key = new URL(location.href).searchParams.get("draft");
  if (!key) return;
  const root = document.documentElement;
  addEventListener("message", async function receive(event) {
    if (event.origin !== location.origin || event.source !== window || event.data?.chartDraft !== key) return;
    removeEventListener("message", receive);
    delete root.dataset.chartReady;
    const url = new URL(location.href);
    url.searchParams.delete("draft");
    history.replaceState(history.state, "", url);
    const { plan } = event.data;
    if (!plan || document.querySelector("dialog[open]")) return toast("Draft unavailable. Reopen the chart panel.", true);
    const fill = planFill(plan);
    if (plan.shot?.startsWith("data:image/jpeg;base64,")) {
      try {
        fill.chart = await keepShot(plan.shot);
        fill.picture = plan.shot;
      } catch {
        toast("Could not attach the chart on this device.", true);
      }
    }
    open(fill);
  });
  root.dataset.chartReady = key;
}
