// "Change where data is saved": pick a place, see what happens, and move there without leaving Floe.
import { openSheet, esc, icon } from "../ui.js";
import { storageMode } from "../../state.js";
import { cloudAvailable, CLOUD_HOME } from "../../stores/cloud.js";

const PLACES = {
  cloud: ["Floe cloud", "Every device you sign in on with Google"],
  google: ["Google Drive", "A private sheet in your own Drive, on every device"],
  local: ["This device only", "Only in this browser. Nothing syncs"],
};
const NAMES = { cloud: "Floe cloud", google: "Google Drive", local: "this device", sheet: "your Apps Script sheet" };

export function openStorageSheet() {
  const from = storageMode();
  let busy = false;
  let moved = false;
  const loading = import("../storage-move.js"); // early, so the tap on Move can still open Google's window
  loading.catch(() => {});
  const d = openSheet({
    title: "Where data is saved",
    cancelLabel: "Close",
    body: `<div class="list" style="margin-top:12px">${Object.entries(PLACES)
      .map(([id, [name, what]]) => {
        const text = `<div class="grow"><div class="title">${name}</div><div class="meta">${what}</div></div>`;
        if (id === from) return `<div class="item" aria-current="true">${text}<span class="pill">Now</span></div>`;
        if (id === "cloud" && !cloudAvailable()) return `<a class="item" href="${CLOUD_HOME}"><div class="grow"><div class="title">${name}</div><div class="meta">Open floejournal.com to use it</div></div>${icon("chev", 'class="chev"')}</a>`;
        return `<button class="item" data-place="${id}" aria-pressed="false">${text}${icon("chev", 'class="chev"')}</button>`;
      })
      .join("")}</div>
      <div data-move hidden><p class="muted" data-move-text aria-live="polite" style="margin:16px 4px"></p><button class="btn primary block" data-go></button></div>
      <p class="form-error" data-move-error role="alert" hidden></p>`,
    onClose: () => moved && location.reload(),
  });
  const $ = (s) => d.querySelector(s);
  let to = "";
  // While a copy runs, nothing in the sheet can close it or start another.
  d.addEventListener("click", (e) => busy && (e.stopImmediatePropagation(), e.preventDefault()), true);
  d.addEventListener("cancel", (e) => busy && e.preventDefault());
  d.addEventListener("click", async (e) => {
    const pick = e.target.closest("[data-place]");
    if (pick && !moved) {
      to = pick.dataset.place;
      d.querySelectorAll("[data-place]").forEach((b) => b.setAttribute("aria-pressed", String(b === pick)));
      $("[data-move-error]").hidden = true;
      $("[data-move]").hidden = false;
      $("[data-move-text]").textContent = `Your trades, accounts and payouts are copied from ${NAMES[from]} to ${NAMES[to]}, then Floe switches over. The old copy isn't deleted. Screenshots stay where they are now.`;
      $("[data-go]").textContent = `Move to ${NAMES[to]}`;
      $("[data-go]").scrollIntoView({ block: "nearest" });
      return;
    }
    if (!e.target.closest("[data-go]")) return;
    if (moved) return d.close();
    busy = true;
    $("[data-go]").disabled = true;
    $("[data-move-error]").hidden = true;
    try {
      const { moveJournal } = await loading;
      const n = await moveJournal(to, { onStep: (t) => ($("[data-move-text]").textContent = t + "…") });
      moved = true;
      if (!d.open) return location.reload();
      $("[data-move-text]").textContent = `Done. ${n.trades} ${n.trades === 1 ? "trade" : "trades"} and ${n.records} other ${n.records === 1 ? "item" : "items"} are now in ${NAMES[to]}.`;
      $(".list").hidden = true;
      $("[data-go]").textContent = "Open my journal";
    } catch (err) {
      $("[data-move-text]").textContent = "Your journal is still where it was.";
      $("[data-move-error]").innerHTML = esc(err.name === "NeedsSignIn" ? "Google sign-in didn't finish. Allow pop-ups for this site and try again." : err.message);
      $("[data-move-error]").hidden = false;
    } finally {
      busy = false;
      $("[data-go]").disabled = false;
    }
  });
}
