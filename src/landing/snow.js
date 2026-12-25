// Light snow for the scenic sections, drawn on a canvas at the screen's full sharpness.
// Flakes sit at three depths: far ones are small and slow, near ones larger, softer and faster.
// It pauses when the section is off screen or the tab is hidden, and never runs with reduced motion.

const sprites = new Map();
function sprite(r, soft) {
  const key = `${r.toFixed(1)}|${soft}`;
  if (sprites.has(key)) return sprites.get(key);
  const pad = Math.ceil(r * (soft ? 3 : 1.8)) + 2;
  const c = document.createElement("canvas");
  c.width = c.height = pad * 2;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(pad, pad, 0, pad, pad, pad);
  if (soft) {
    grad.addColorStop(0, "rgba(255,255,255,.95)");
    grad.addColorStop(.28, "rgba(255,255,255,.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
  } else {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(.5, "rgba(255,255,255,.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, pad * 2, pad * 2);
  // A faint cool rim so flakes still read against bright sky.
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = "rgba(120,160,210,.10)";
  g.beginPath(); g.arc(pad, pad, Math.max(1, r * 1.15), 0, Math.PI * 2); g.fill();
  const out = { c, pad };
  sprites.set(key, out);
  return out;
}

const LAYERS = [
  { share: .55, r: [.6, 1.2], speed: [10, 18], sway: 10, alpha: [.45, .7], soft: false },
  { share: .33, r: [1.2, 2.1], speed: [18, 30], sway: 18, alpha: [.6, .85], soft: false },
  { share: .12, r: [2.4, 3.6], speed: [32, 48], sway: 26, alpha: [.35, .6], soft: true },
];
const rnd = (a, b) => a + Math.random() * (b - a);

function field(canvas) {
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, dpr = 1, flakes = [], running = false, visible = false, last = 0, raf = 0, t = 0;
  let gust = 0, gustTarget = 0, px = 0;

  function make(y) {
    const roll = Math.random();
    let acc = 0, L = LAYERS[0];
    for (const l of LAYERS) { acc += l.share; if (roll <= acc) { L = l; break; } }
    const r = rnd(...L.r);
    return { x: Math.random() * w, y: y ?? Math.random() * h, r, vy: rnd(...L.speed), sway: L.sway * rnd(.5, 1),
      ph: Math.random() * Math.PI * 2, f: rnd(.25, .6), a: rnd(...L.alpha), tw: rnd(.6, 1.6), depth: L.r[0], s: sprite(r, L.soft) };
  }

  function size() {
    const b = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = b.width; h = b.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.min(150, Math.round((w * h) / 9500));
    while (flakes.length < want) flakes.push(make());
    flakes.length = want;
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(.05, (now - (last || now)) / 1000);
    last = now; t += dt;
    if (Math.random() < dt * .15) gustTarget = rnd(-14, 22);
    gustTarget *= 1 - dt * .2;
    gust += (gustTarget - gust) * Math.min(1, dt * .8);
    ctx.clearRect(0, 0, w, h);
    for (const p of flakes) {
      p.y += p.vy * dt;
      p.x += (gust * (p.depth / 2) + Math.sin(t * p.f + p.ph) * p.sway * .35 + px * p.depth * 2) * dt;
      if (p.y - p.r > h) { Object.assign(p, make(-8)); }
      if (p.x < -10) p.x += w + 20; else if (p.x > w + 10) p.x -= w + 20;
      const shimmer = .82 + .18 * Math.sin(t * p.tw + p.ph);
      // Fade near the bottom so flakes melt into the water instead of stopping at an edge.
      const fade = Math.min(1, Math.max(0, (h - p.y) / (h * .18)));
      ctx.globalAlpha = p.a * shimmer * fade;
      ctx.drawImage(p.s.c, p.x - p.s.pad, p.y - p.s.pad);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }

  function update() {
    const go = visible && !document.hidden;
    if (go && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); canvas.classList.add("on"); }
    else if (!go && running) { running = false; cancelAnimationFrame(raf); }
  }

  size();
  new ResizeObserver(() => size()).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }, { rootMargin: "80px" }).observe(canvas);
  document.addEventListener("visibilitychange", update);
  // The pointer nudges the snow a little, as if the wind followed it.
  canvas.parentElement.addEventListener("pointermove", (e) => {
    const b = canvas.getBoundingClientRect();
    px = ((e.clientX - b.left) / b.width - .5) * 6;
  }, { passive: true });
  canvas.parentElement.addEventListener("pointerleave", () => { px = 0; }, { passive: true });
}

export function initSnow() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const c of document.querySelectorAll("[data-snow]")) field(c);
}
