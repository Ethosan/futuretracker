// Small DOM helpers: escaping, money, icons, sheets and toasts.
import { esc } from "../format.js";
import { formatNumber, formatDate } from "../intl.js";
export { esc };

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const CENTS = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const DOLLARS = { minimumFractionDigits: 0, maximumFractionDigits: 0 };
export function usd(v, { sign = true, cents = true } = {}) {
  const n = Number(v) || 0;
  const s = formatNumber(Math.abs(n), "en-US", cents ? CENTS : DOLLARS);
  // Anything that rounds to $0 shows as $0, never −$0 or +$0.
  const r = cents ? Math.round(n * 100) : Math.round(n);
  return (r < 0 ? "−" : sign && r > 0 ? "+" : "") + "$" + s;
}
export const usd0 = (v, sign = false) => usd(v, { sign, cents: false });
export const cls = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "");
export const pct = (v, d = 0) => (v == null || !isFinite(v) ? "—" : v.toFixed(d) + "%");

export function compact(v) {
  const n = Math.abs(Number(v) || 0);
  const s = n >= 10000 ? (n / 1000).toFixed(0) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : n.toFixed(0);
  return (v < 0 ? "−" : v > 0 ? "+" : "") + s;
}

// thisYear is only passed in by tests, so the year a date is read in can be held fixed.
export function niceDate(iso, opts = { weekday: "short", day: "numeric", month: "short" }, thisYear = new Date().getFullYear()) {
  if (!iso) return "";
  const d = new Date(iso + "T12:00");
  const y = thisYear;
  return formatDate(d, undefined, d.getFullYear() === y ? opts : { ...opts, year: "numeric" });
}

const P = {
  today: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 9h16M8 2.5v3M16 2.5v3"/><path d="M8 13.5h3"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-5v6h-4A1.5 1.5 0 0 1 4 19z"/>',
  trades: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  month: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h.01"/>',
  year: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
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
  pin: '<path d="M12 17v4M8 3h8l-1 6 3 3v2H6v-2l3-3z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  compare: '<path d="M7 4v16M17 4v16M4 8h6M14 16h6"/>',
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

// Whole dollars, short when large: $840, $4,210, $52.1k, +$2.2k.
export function money(v, { sign = false } = {}) {
  const n = Number(v) || 0;
  const a = Math.abs(n);
  // Whole dollars; a million and up reads as $1.14M so it never runs off the screen.
  const s = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M" : Math.round(a).toLocaleString("en-US");
  const r = Math.round(n);
  return (r < 0 ? "−" : sign && r > 0 ? "+" : "") + "$" + s;
}

// Concentric progress rings, like Activity rings. Each ring: { v: 0 to 1 or null, tone }.
export function rings(list, size = 64) {
  const stroke = size >= 60 ? 7 : 4;
  const gap = size >= 60 ? 2 : 1;
  let r = size / 2 - stroke / 2;
  const out = list.map((x) => {
    const c = 2 * Math.PI * r;
    const v = x.v == null ? 0 : Math.max(0, Math.min(1, x.v));
    const s = `<circle class="rt" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" stroke-width="${stroke}"/>${
      x.v == null ? "" : `<circle class="rv-${x.tone}" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" stroke-width="${stroke}" stroke-dasharray="${(c * Math.max(v, 0.001)).toFixed(2)} ${c.toFixed(2)}"/>`
    }`;
    r -= stroke + gap;
    return s;
  });
  return `<svg class="rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${out.join("")}</svg>`;
}

// A small (i) that shows its note when tapped.
export const info = (text) => `<button type="button" class="info" data-info="${esc(text)}" aria-label="More about this">i</button>`;
