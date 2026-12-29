// Account picker for a trade, one step at a time: the chosen account sits on one line; tap it to pick the
// firm first, then that firm's account, narrowed by type, size, name or number when the firm has many.
import { app } from "../store.js";
import { markFor, firmMark, markTile } from "../marks.js";
import { pickerModel } from "../pick-model.js";
import { esc, $, $$ } from "../ui.js";

const nowLine = (firm, row, value) => {
  const mark = row ? markTile(markFor(row.a, app.logos), 32) : markTile(firmMark("other", app.logos), 32);
  return `${mark}<span class="ap-main"><span class="ap-firm">${esc(firm?.name || "Account")}</span><span class="ap-name">${esc(row ? row.name : value)}</span>${row && row.name!==value ? `<small>${esc(value)}</small>` : ""}</span><span class="ap-change">Change</span>`;
};

const rowHtml = (r, value) =>
  `<button type="button" class="ap-row" data-ap-pick="${esc(r.v)}" aria-pressed="${r.v === value}"><span class="ap-rt"><b>${esc(r.name)}</b><small>${esc([r.line,r.v].filter(Boolean).join(" · "))}</small></span></button>`;

function accountsStep(f, value, filt = {}) {
  const many = f.rows.length > 3;
  const types = many && f.types.length > 1 ? f.types : [];
  const sizes = many && f.sizes.length > 1 ? f.sizes : [];
  const q = (filt.q || "").trim().toLowerCase();
  const rows = f.rows.filter((r) => (!filt.type || r.type === filt.type) && (!filt.size || r.size === filt.size) && (!q || r.find.includes(q)));
  const filterChips = (kind, list, on) =>
    list.length ? `<div class="chips scroll-x ap-filter" data-ap-filter="${kind}">${["", ...list].map((x) => `<button type="button" class="chip" data-ap-${kind}="${esc(x)}" aria-pressed="${(on || "") === x}">${esc(x || (kind === "type" ? "All types" : "All sizes"))}</button>`).join("")}</div>` : "";
  return `${filterChips("type", types, filt.type)}${filterChips("size", sizes, filt.size)}${
    f.rows.length > 6 ? `<input class="ap-search" type="search" data-ap-q placeholder="Name or number" value="${esc(filt.q || "")}" aria-label="Find an account by name or number">` : ""
  }<div class="ap-list" data-ap-rows>${rows.length ? rows.map((r) => rowHtml(r, value)).join("") : `<div class="ap-empty">No ${esc(f.name)} account matches</div>`}</div>`;
}

export function accountPicker(accounts, value) {
  const firms = pickerModel(accounts);
  const firm = firms.find((f) => f.rows.some((r) => r.v === value));
  const row = firm?.rows.find((r) => r.v === value);
  const open = !row && firms.length > 0;
  return `<div class="acc-pick" data-accpick>
    <div data-chips="acct" hidden><button type="button" class="chip" data-v="${esc(value)}" aria-pressed="true"></button></div>
    <button type="button" class="ap-now" data-ap-open aria-expanded="${open}">${nowLine(firm, row, value)}</button>
    <div class="ap-steps" data-ap-steps ${open ? "" : "hidden"}>
      ${firms.length > 1 ? `<div class="ap-label">Firm</div><div class="chips scroll-x ap-firms">${firms.map((f) => `<button type="button" class="chip ap-firm-chip" data-ap-firm="${esc(f.key)}" aria-pressed="${f === (firm || firms[0])}">${markTile(firmMark(f.key, app.logos), 18)}<span>${esc(f.name)}</span><small>${f.rows.length}</small></button>`).join("")}</div><div class="ap-label">Account</div>` : ""}
      <div data-ap-accounts>${firms.length ? accountsStep(firm || firms[0], value) : ""}</div>
    </div>
  </div>`;
}

// Wires one picker. onPick runs after a new account is chosen.
export function bindAccountPicker(root, accounts, onPick = () => {}) {
  const box = $("[data-accpick]", root);
  if (!box) return;
  const firms = pickerModel(accounts);
  const value = () => $('[data-chips="acct"] .chip', box).dataset.v;
  let firm = firms.find((f) => f.rows.some((r) => r.v === value())) || firms[0];
  let filt = {};
  const steps = $("[data-ap-steps]", box);
  const openBtn = $("[data-ap-open]", box);
  const drawAccounts = (keepFocus) => {
    $("[data-ap-accounts]", box).innerHTML = firm ? accountsStep(firm, value(), filt) : "";
    if (keepFocus) {
      const q = $("[data-ap-q]", box);
      q?.focus();
      q?.setSelectionRange(q.value.length, q.value.length);
    }
  };
  const setOpen = (on) => {
    if (on) {
      firm = firms.find((f) => f.rows.some((r) => r.v === value())) || firm;
      filt = {};
      for (const c of $$("[data-ap-firm]", box)) c.setAttribute("aria-pressed", String(c.dataset.apFirm === firm?.key));
      drawAccounts();
    }
    steps.hidden = !on;
    openBtn.setAttribute("aria-expanded", String(on));
  };
  box.addEventListener("click", (e) => {
    if (e.target.closest("[data-ap-open]")) return setOpen(steps.hidden);
    const fb = e.target.closest("[data-ap-firm]");
    if (fb) {
      firm = firms.find((f) => f.key === fb.dataset.apFirm) || firm;
      filt = {};
      for (const c of $$("[data-ap-firm]", box)) c.setAttribute("aria-pressed", String(c === fb));
      drawAccounts();
      if (firm?.rows.length === 1) $("[data-ap-pick]", box)?.click();
      return;
    }
    const tb = e.target.closest("[data-ap-type]");
    if (tb) return (filt.type = tb.dataset.apType), drawAccounts();
    const sb = e.target.closest("[data-ap-size]");
    if (sb) return (filt.size = sb.dataset.apSize), drawAccounts();
    const pick = e.target.closest("[data-ap-pick]");
    if (pick) {
      const v = pick.dataset.apPick;
      const row = firm.rows.find((r) => r.v === v);
      setValue(box, v, firm, row);
      drawAccounts();
      setOpen(false);
      openBtn.focus({preventScroll:true});
      onPick(v);
    }
  });
  // Enter in the search box would send the whole trade form.
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-ap-q]")) e.preventDefault();
  });
  box.addEventListener("input", (e) => {
    if (!e.target.matches("[data-ap-q]")) return;
    filt.q = e.target.value;
    drawAccounts(true);
  });
}

// Puts an account in the picker, also one typed by hand that isn't in the list yet.
export function setValue(box, v, firm = null, row = null) {
  const chip = $('[data-chips="acct"] .chip', box);
  chip.dataset.v = v;
  const open = $("[data-ap-open]", box);
  open.innerHTML = nowLine(firm, row, v);
  open.setAttribute("aria-expanded", "false");
  $("[data-ap-steps]", box).hidden = true;
  box.dispatchEvent(new Event("change", { bubbles: true }));
}
