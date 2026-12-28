// Sideways rows for people with a mouse: turn the wheel over one, or drag it. Touch and trackpads already work.
const ROWS = ".wiz-rail, .ring-strip, .pin-strip, .chips.scroll-x, .tabs, .look-strip, .art-grid";
const overflows = (el) => el.scrollWidth > el.clientWidth + 1;
const snaps = (el) => getComputedStyle(el).scrollSnapType.includes("mandatory");
const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const rowAt = (e) => {
  const row = e.target.closest?.(ROWS);
  return row && overflows(row) ? row : null;
};

// Where each card rests, capped at the furthest the row can go.
const stops = (row) => {
  const first = row.firstElementChild.offsetLeft;
  return [...row.children].map((c) => Math.min(c.offsetLeft - first, row.scrollWidth - row.clientWidth));
};
const nearest = (list, x) => list.reduce((best, s, i) => (Math.abs(s - x) < Math.abs(list[best] - x) ? i : best), 0);

export function stepRow(row, by) {
  const list = stops(row);
  const i = Math.max(0, Math.min(list.length - 1, nearest(list, row.scrollLeft) + by));
  row.scrollTo({ left: list[i], behavior: smooth() });
}

// Tall cards sit inside a sheet that scrolls up and down, and that keeps the wheel while it has somewhere to go.
function pageNeedsWheel(row) {
  if (row.clientHeight < 200) return false;
  for (let el = row.parentElement; el; el = el.parentElement) {
    const scrolls = el === document.scrollingElement || /auto|scroll/.test(getComputedStyle(el).overflowY);
    if (scrolls && el.scrollHeight > el.clientHeight + 1) return true;
  }
  return false;
}

export function startSideScroll() {
  let lastStep = 0;
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    const row = rowAt(e);
    if (!row || pageNeedsWheel(row)) return;
    const end = row.scrollWidth - row.clientWidth;
    if (e.deltaY < 0 ? row.scrollLeft <= 1 : row.scrollLeft >= end - 1) return;
    e.preventDefault();
    if (!snaps(row)) return void (row.scrollLeft += e.deltaMode ? e.deltaY * 32 : e.deltaY);
    if (e.timeStamp - lastStep < 300) return;
    lastStep = e.timeStamp;
    stepRow(row, Math.sign(e.deltaY));
  }, { passive: false });

  let drag = null;
  addEventListener("pointerdown", (e) => {
    drag = null;
    if (e.pointerType !== "mouse" || e.button || e.target.closest?.("input, select, textarea, .look-strip")) return;
    const row = rowAt(e);
    if (row) drag = { row, x: e.clientX, from: row.scrollLeft, moved: false };
  });
  addEventListener("pointermove", (e) => {
    if (!drag) return;
    const by = e.clientX - drag.x;
    if (!drag.moved && Math.abs(by) < 6) return;
    drag.moved = true;
    drag.row.style.scrollSnapType = "none";
    drag.row.scrollLeft = drag.from - by;
  });
  const drop = () => {
    if (!drag?.moved) return void (drag = null);
    const { row, from } = drag;
    drag = null;
    // The click that ends a drag must not press whatever is under the pointer.
    const swallow = (e) => (e.preventDefault(), e.stopPropagation());
    addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", swallow, { capture: true }), 0);
    const restore = () => (row.style.scrollSnapType = "");
    restore();
    if (!snaps(row)) return;
    row.style.scrollSnapType = "none";
    const list = stops(row);
    const start = nearest(list, from);
    const gone = row.scrollLeft - from;
    let to = nearest(list, row.scrollLeft);
    if (to === start && Math.abs(gone) > 40) to = Math.max(0, Math.min(list.length - 1, start + Math.sign(gone)));
    row.scrollTo({ left: list[to], behavior: smooth() });
    setTimeout(restore, 450);
  };
  addEventListener("pointerup", drop);
  addEventListener("pointercancel", drop);
  addEventListener("dragstart", (e) => drag && e.preventDefault());
}
