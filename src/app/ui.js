// Small DOM helpers: escaping, money, icons, sheets and toasts.
import { esc } from "../format.js";
export { esc };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function usd(v, { sign = true, cents = true } = {}) {
  const n = Number(v) || 0;
  const s = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
  return (n < 0 ? "−" : sign && n > 0 ? "+" : "") + "$" + s;
}
export const usd0 = (v, sign = false) => usd(v, { sign, cents: false });
export const cls = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
export const pct = (v, d = 0) => (v == null || !isFinite(v) ? "—" : v.toFixed(d) + "%");

export function compact(v) {
  const n = Math.abs(Number(v) || 0);
  const s = n >= 10000 ? (n / 1000).toFixed(0) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : n.toFixed(0);
  return (v < 0 ? "−" : v > 0 ? "+" : "") + s;
}

export function niceDate(iso, opts = { weekday: "short", day: "numeric", month: "short" }) {
  if (!iso) return "";
  const d = new Date(iso + "T12:00");
  const y = new Date().getFullYear();
  return d.toLocaleDateString(undefined, d.getFullYear() === y ? opts : { ...opts, year: "numeric" });
}

const P = {
  today: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 9h16M8 2.5v3M16 2.5v3"/><path d="M8 13.5h3"/>',
  trades: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  accounts: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  insights: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sync: '<path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
};
export const icon = (name, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || ""}</svg>`;

let toastTimer;
export function toast(msg, err = false) {
  let el = $("#toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.className = "toast" + (err ? " err" : "");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), err ? 5000 : 2600);
}

// A bottom sheet on phones, a centred panel on desktop. Returns the dialog; render fills its body.
export function openSheet({ title, body, onDone, doneLabel = "Save", cancelLabel = "Cancel", onClose }) {
  const d = document.createElement("dialog");
  d.className = "sheet";
  d.innerHTML = `<div class="sheet-head"><button class="link" data-x="cancel">${esc(cancelLabel)}</button><h3>${esc(title)}</h3>${
    onDone ? `<button class="link" data-x="done">${esc(doneLabel)}</button>` : "<span></span>"
  }</div><div class="sheet-body"></div>`;
  document.body.append(d);
  const bodyEl = d.querySelector(".sheet-body");
  if (typeof body === "string") bodyEl.innerHTML = body;
  else if (body) bodyEl.append(body);
  d.addEventListener("click", async (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x;
    if (x === "cancel") d.close();
    if (x === "done") {
      const btn = e.target.closest("[data-x]");
      btn.disabled = true;
      try {
        const ok = await onDone(bodyEl, d);
        if (ok !== false) d.close();
      } catch (err) {
        toast(err.message || String(err), true);
      } finally {
        btn.disabled = false;
      }
    }
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close();
    }
  });
  d.addEventListener("close", () => {
    onClose?.();
    d.remove();
  });
  d.showModal();
  return d;
}

export function confirmSheet(title, text, actionLabel = "Delete") {
  return new Promise((resolve) => {
    let ok = false;
    openSheet({
      title,
      body: `<p class="muted" style="margin:16px 4px">${esc(text)}</p>`,
      doneLabel: actionLabel,
      onDone: () => {
        ok = true;
      },
      onClose: () => resolve(ok),
    });
  });
}

// Chip groups: <div class="chips" data-chips="name" data-multi>...</div>
export function chipValues(root, name) {
  return $$(`[data-chips="${name}"] .chip[aria-pressed="true"]`, root).map((b) => b.dataset.v);
}
export function bindChips(root) {
  root.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-chips] .chip");
    if (!chip) return;
    const group = chip.closest("[data-chips]");
    const on = chip.getAttribute("aria-pressed") === "true";
    if (!group.hasAttribute("data-multi")) for (const c of $$(".chip", group)) c.setAttribute("aria-pressed", "false");
    chip.setAttribute("aria-pressed", String(group.hasAttribute("data-multi") || group.hasAttribute("data-clearable") ? !on : true));
    group.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
export const chips = (name, options, selected = [], { multi = false, clearable = true } = {}) =>
  `<div class="chips wrap" data-chips="${esc(name)}" ${multi ? "data-multi" : ""} ${clearable ? "data-clearable" : ""}>${options
    .map((o) => {
      const v = typeof o === "object" ? o.v : o;
      const l = typeof o === "object" ? o.l : o;
      return `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="${selected.includes(v)}">${esc(l)}</button>`;
    })
    .join("")}</div>`;

export const seg = (name, options, value, opts = {}) =>
  `<div class="seg" data-seg="${esc(name)}"${opts.optional ? " data-optional" : ""}>${options
    .map((o) => `<button type="button" data-v="${esc(o.v)}" aria-pressed="${o.v === value}">${esc(o.l)}</button>`)
    .join("")}</div>`;
export function bindSeg(root, onChange) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-seg] button");
    if (!b) return;
    const g = b.closest("[data-seg]");
    // An optional choice can be tapped again to clear it.
    const clear = g.hasAttribute("data-optional") && b.getAttribute("aria-pressed") === "true";
    for (const x of $$("button", g)) x.setAttribute("aria-pressed", String(!clear && x === b));
    onChange?.(g.dataset.seg, b.dataset.v);
  });
}
export const segValue = (root, name) => $(`[data-seg="${name}"] button[aria-pressed="true"]`, root)?.dataset.v;
