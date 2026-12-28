// Looks: the material the app is made of. Each one reacts to touch and scroll in its own way:
// Glass frosts over and wipes clear, Titanium catches a moving light, Midnight is lit by your finger,
// Editorial prints its numbers. Kept per device, so a phone and a computer can differ.
export const LOOKS = [
  { id: "frost", name: "Original", bar: "#f2f6fb" },
  { id: "ticker", name: "Ticker", bar: "#ffffff" },
  { id: "aurora", name: "Aurora", bar: "#eef3f8" },
  { id: "desk", name: "Desk", bar: "#f1f3f5" },
  { id: "glass", name: "Glass", bar: "#e9f1f9" },
  { id: "titanium", name: "Titanium", bar: "#dfe1e4" },
  { id: "midnight", name: "Midnight", bar: "#0a0d12" },
  { id: "editorial", name: "Editorial", bar: "#f5f3ee" },
];
const KEY = "ft.look", FX = "ft.effects";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window: the look lasts until reload */ } };
export const lookOf = (id) => LOOKS.find((l) => l.id === id) || LOOKS[0];
// A link can open in a look, e.g. ?look=aurora, so a preview can be shared. It is saved like a pick in Settings.
const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("look");
if (asked && LOOKS.some((l) => l.id === asked)) write(KEY, asked);
const system = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
const preferred = () => system?.matches ? "midnight" : "frost";
let current = lookOf(read(KEY) || preferred()).id;
system?.addEventListener("change", () => {
  if (read(KEY)) return;
  current = preferred();
  paintLook();
});
let effects = read(FX) !== "off";
export const getLook = () => current;
export const effectsOn = () => effects;
const calm = () => !effects || matchMedia("(prefers-reduced-motion: reduce)").matches;

export function paintLook() {
  const d = document.documentElement;
  d.dataset.look = current;
  d.dataset.fx = calm() ? "off" : "on";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", lookOf(current).bar);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", current === "midnight" ? "dark" : "light");
  wake();
}
export function setEffects(on) {
  effects = on;
  write(FX, on ? "on" : "off");
  paintLook();
}
// The new look opens out from the spot you tapped, where the browser can do that.
export function setLook(id, x = innerWidth / 2, y = innerHeight / 2, redraw = () => {}) {
  if (id === current) { write(KEY, current); return; }
  current = lookOf(id).id;
  write(KEY, current);
  const go = () => (paintLook(), redraw());
  if (calm() || !document.startViewTransition) return go();
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.documentElement.classList.add("look-change");
  const t = document.startViewTransition(go);
  t.ready
    .then(() => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 620, easing: "cubic-bezier(.3,.7,.2,1)", pseudoElement: "::view-transition-new(root)" }))
    .catch(() => {});
  t.finished.catch(() => {}).finally(() => document.documentElement.classList.remove("look-change"));
}

// ---- One light, shared by every surface. It eases after the finger, then rests, and nothing runs while it rests. ----
const LIT = ".f-hero, .panel, .card, .list, .money-strip, .pin-card, .ny-chip, .tabbar, .fab, .look-card";
const light = { x: 0, y: 0, tx: 0, ty: 0, on: false };
let frame = 0, idle = 0;
const rest = () => ((light.tx = innerWidth * 0.78), (light.ty = innerHeight * 0.16));
function tick() {
  frame = 0;
  const dx = light.tx - light.x, dy = light.ty - light.y;
  light.x += dx * 0.16;
  light.y += dy * 0.16;
  const root = document.documentElement.style;
  root.setProperty("--px", light.x.toFixed(1) + "px");
  root.setProperty("--py", light.y.toFixed(1) + "px");
  // Metal turns with the light and with the page, as if you tilted it.
  root.setProperty("--turn", ((light.x / innerWidth - 0.5) * 70 + (light.y / innerHeight - 0.5) * 26 + scrollY * 0.09).toFixed(1) + "deg");
  root.setProperty("--sheen", (50 + (light.x / innerWidth - 0.5) * 90 + scrollY * 0.12).toFixed(1) + "%");
  const boxes = [...document.querySelectorAll(LIT)].map((el) => [el, el.getBoundingClientRect()]);
  for (const [el, b] of boxes) {
    if (b.bottom < -80 || b.top > innerHeight + 80) continue;
    el.style.setProperty("--lx", (light.x - b.left).toFixed(1) + "px");
    el.style.setProperty("--ly", (light.y - b.top).toFixed(1) + "px");
  }
  if (Math.abs(dx) + Math.abs(dy) > 0.6) wake();
}
export function wake() {
  if (!frame && current !== "frost" && !calm()) frame = requestAnimationFrame(tick);
}
function move(x, y) {
  light.tx = x;
  light.ty = y;
  clearTimeout(idle);
  idle = setTimeout(() => (rest(), wake()), 2600);
  wake();
}
export function startLooks() {
  rest();
  light.x = light.tx;
  light.y = light.ty;
  paintLook();
  addEventListener("pointermove", (e) => move(e.clientX, e.clientY), { passive: true });
  addEventListener("pointerdown", (e) => (move(e.clientX, e.clientY), ink(e)), { passive: true });
  // Pointer events stop once a touch turns into a scroll; touch events keep going.
  addEventListener("touchmove", (e) => move(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", wake, { passive: true });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", paintLook);
}

// Editorial: a press leaves a drop of ink that soaks into the paper.
function ink(e) {
  if (current !== "editorial" || calm()) return;
  const el = e.target.closest?.("button, a, .item, summary");
  if (!el || el.closest(".look-strip")) return;
  const b = el.getBoundingClientRect();
  const drop = document.createElement("span");
  drop.className = "ink-clip";
  drop.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;border-radius:${getComputedStyle(el).borderRadius}`;
  drop.innerHTML = `<i style="left:${e.clientX - b.left}px;top:${e.clientY - b.top}px"></i>`;
  (el.closest("dialog") || document.body).append(drop);
  setTimeout(() => drop.remove(), 750);
}

// Editorial: the total is set like type, each digit rolling into place. False when another look should count instead.
export function printNumber(el, text) {
  if (current !== "editorial" || calm()) return false;
  const run = (el.dataset.run = String(Math.random()));
  el.setAttribute("aria-label", text);
  el.innerHTML = [...text]
    .map((c, i) => (/\d/.test(c) ? `<span class="reel" aria-hidden="true"><span style="--to:${-(10 + +c)};--i:${i}">${"01234567890123456789".split("").map((n) => `<b>${n}</b>`).join("")}</span></span>` : `<span aria-hidden="true">${c}</span>`))
    .join("");
  setTimeout(() => {
    if (el.dataset.run !== run || !el.querySelector(".reel")) return;
    el.textContent = text;
    el.removeAttribute("aria-label");
  }, 1150);
  return true;
}

// Glass: the month card is frosted. A finger clears it, and it slowly freezes over again.
export function frostCard(card) {
  if (current !== "glass" || calm()) return;
  const c = document.createElement("canvas");
  c.className = "frost-layer";
  c.setAttribute("aria-hidden", "true");
  card.prepend(c);
  const g = c.getContext("2d");
  const w = (c.width = Math.max(1, Math.round(card.clientWidth))), h = (c.height = Math.max(1, Math.round(card.clientHeight)));
  // Frost: a fine white grain, clouded unevenly and thickest at the edges, like a cold window.
  const ice = document.createElement("canvas");
  ice.width = w;
  ice.height = h;
  const q = ice.getContext("2d");
  const img = q.createImageData(w, h);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const edge = Math.min(1, Math.min(x, w - x, y, h - y) / 46);
      const cloud = Math.sin(x / 41 + Math.sin(y / 23) * 1.7) * Math.cos(y / 33 - x / 67);
      const grain = rnd();
      img.data[i] = 236 + grain * 19;
      img.data[i + 1] = 244 + grain * 11;
      img.data[i + 2] = 251 + grain * 4;
      img.data[i + 3] = 255 * Math.min(0.96, 0.7 + (1 - edge) * 0.2 + cloud * 0.05 + (grain - 0.5) * 0.14);
    }
  q.putImageData(img, 0, 0);
  g.drawImage(ice, 0, 0);
  let last = 0, busy = false, px = null, py = null;
  function freeze(now) {
    if (!c.isConnected) return;
    const age = now - last;
    if (age > 700) {
      g.globalAlpha = 0.022;
      g.drawImage(ice, 0, 0);
      g.globalAlpha = 1;
    }
    if (age < 5200) return requestAnimationFrame(freeze);
    g.clearRect(0, 0, w, h);
    g.drawImage(ice, 0, 0);
    busy = false;
  }
  const wipe = (e) => {
    const b = card.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    const n = px == null ? 1 : Math.min(24, Math.ceil(Math.hypot(x - px, y - py) / 9));
    g.globalCompositeOperation = "destination-out";
    for (let i = 1; i <= n; i++) {
      const cx = px == null ? x : px + ((x - px) * i) / n, cy = py == null ? y : py + ((y - py) * i) / n;
      const r = g.createRadialGradient(cx, cy, 6, cx, cy, 44);
      r.addColorStop(0, "rgba(0,0,0,.55)");
      r.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = r;
      g.fillRect(cx - 44, cy - 44, 88, 88);
    }
    g.globalCompositeOperation = "source-over";
    [px, py, last] = [x, y, performance.now()];
    if (!busy) (busy = true), requestAnimationFrame(freeze);
  };
  card.addEventListener("pointermove", wipe);
  card.addEventListener("pointerdown", (e) => ((px = py = null), wipe(e)));
  card.addEventListener("pointerleave", () => (px = py = null));
}

// The picker in Settings: each card is a small piece of the real material.
export const lookPicker = () => `<div class="group-label">Look</div>
  <div class="look-strip" role="group" aria-label="Look">${LOOKS.map((l) => `<button type="button" class="look-card" data-pick-look="${l.id}" aria-pressed="${l.id === current}"><span class="look-chip lk-${l.id}" aria-hidden="true"><b>+$459</b><svg viewBox="0 0 100 30" preserveAspectRatio="none"><path d="M0 18 L20 23 L40 26 L60 19 L80 8 L100 3" fill="none" vector-effect="non-scaling-stroke"/></svg></span><span class="look-name">${l.name}</span></button>`).join("")}</div>
  <div class="list"><div class="item"><div class="grow"><div class="title">Touch effects</div></div><input type="checkbox" class="toggle" data-effects aria-label="Touch effects" ${effects ? "checked" : ""}></div></div>`;
