// Floe help and legal pages: light snow over the scene, the sticky bar, the on-page contents list,
// support search and the box of details to copy into a problem report. Plain module, no build step.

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

function initSnow() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const c of document.querySelectorAll("[data-snow]")) field(c);
}

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

initSnow();

// The top bar turns solid once the page moves.
const top = $(".top");
if (top) { const f = () => top.classList.toggle("solid", scrollY > 12); addEventListener("scroll", f, { passive: true }); f(); }

// On-page contents list built from the headings, with the current section marked.
const toc = $("[data-toc]");
if (toc) {
  const heads = $$(".prose h2, .group > h2");
  for (const h of heads) {
    if (!h.id) h.id = h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const a = document.createElement("a");
    a.href = "#" + h.id;
    a.textContent = h.textContent.trim();
    toc.append(a);
  }
  const links = $$("a", toc);
  const spy = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) links.forEach((a) => a.classList.toggle("here", a.hash === "#" + e.target.id));
  }, { rootMargin: "-20% 0px -70% 0px" });
  heads.forEach((h) => spy.observe(h));
}

// Support search: filters the answers as you type and opens the ones that match.
const q = $("[data-search]");
if (q) {
  const items = $$(".qa");
  const groups = $$(".group:not(#contact)");
  const empty = $("[data-empty]");
  const topics = $("[data-topics]");
  const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const run = () => {
    const words = norm(q.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const it of items) {
      // Match the answer and its group's title, so "widget" also finds the answers under Android widgets.
      const text = norm((it.dataset.keywords || "") + " " + it.textContent + " " + (it.closest(".group")?.querySelector("h2")?.textContent || ""));
      const ok = words.every((w) => text.includes(w));
      it.hidden = !ok;
      it.open = words.length > 0 && ok;
      if (ok) shown++;
    }
    for (const g of groups) g.hidden = !$$(".qa", g).some((it) => !it.hidden);
    if (topics) topics.hidden = words.length > 0;
    if (empty) empty.classList.toggle("on", shown === 0);
  };
  q.addEventListener("input", run);
  const start = new URLSearchParams(location.search).get("q");
  if (start) { q.value = start; run(); }
}

// Open an answer when its link is followed, for example /support#widgets-empty.
const openHash = () => {
  const t = location.hash && document.getElementById(location.hash.slice(1));
  if (t && t.matches(".qa")) {
    if (t.hidden && q) {
      q.value = "";
      q.dispatchEvent(new Event("input"));
    }
    t.open = true;
    t.scrollIntoView();
  }
};
addEventListener("hashchange", openHash);
openHash();

// Details to copy into a problem report. Nothing is sent anywhere unless you paste or email it.
const diag = $("[data-diag]");
if (diag) {
  const ver = document.querySelector('meta[name="app-version"]')?.content || "unknown";
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const rows = {
    "Floe version": ver,
    "Browser": navigator.userAgent,
    "Opened as": standalone ? "Installed app" : "Browser tab",
    "Screen": `${screen.width}×${screen.height} at ${devicePixelRatio}x`,
    "Online": navigator.onLine ? "Yes" : "No",
    "Offline copy": "Checking",
    "Time zone": Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown",
  };
  const draw = () => {
    diag.replaceChildren();
    for (const [k, v] of Object.entries(rows)) {
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd"); dd.textContent = v;
      diag.append(dt, dd);
    }
  };
  draw();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration()
      .then((r) => { rows["Offline copy"] = r ? (r.active ? "Installed" : "Installing") : "Not installed"; draw(); })
      .catch(() => { rows["Offline copy"] = "Unknown"; draw(); });
  } else { rows["Offline copy"] = "Not supported"; draw(); }
  const text = () => Object.entries(rows).map(([k, v]) => `${k}: ${v}`).join("\n");
  const form = $("#report");
  const message = $("#message");
  const include = $("#include");
  const status = $("#report-status");
  const manual = $("#manual-copy");
  const { area, kind } = form.elements;
  if (new URLSearchParams(location.search).get("area") === "recorder") area.value = "Recorder";

  function update() {
    const bug = kind.value === "Report a bug";
    $(".report-label").textContent = bug ? "What happened?" : "Your question";
    message.placeholder = bug ? "What did you try? What did you expect to happen?" : "What would you like help with?";
    $("#length").textContent = message.value.length + " / " + message.maxLength;
    diag.hidden = !include.checked;
    message.removeAttribute("aria-invalid");
    status.textContent = "";
    manual.hidden = true;
    manual.value = "";
  }
  form.addEventListener("input", update);
  update();

  function report() {
    if (!message.value.trim()) {
      status.textContent = "Write a message first.";
      message.setAttribute("aria-invalid", "true");
      message.focus();
      return;
    }
    return {
      subject: "Floe " + area.value + " - " + kind.value,
      body: message.value.trim() + (include.checked ? "\n\n" + text() : ""),
    };
  }

  const address = "contact@floejournal.com";
  // Public, insert-only feedback client. The same UUID identifies a retry after a timeout.
  const send = $("#send-report");
  const reply = $("#reply");
  let pendingId, sending = false;
  form.addEventListener("input", () => {
    pendingId = null;
    send.disabled = false;
    send.textContent = "Send to support";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (sending || send.disabled) return;
    const draft = report();
    if (!draft) return;
    if (!reply.validity.valid) {
      status.textContent = "Enter a valid email address or leave it blank.";
      reply.focus();
      return;
    }
    sending = true;
    const controls = [...form.elements].filter(el => !el.disabled);
    controls.forEach(el => el.disabled = true);
    send.textContent = "Sending...";
    status.textContent = "";
    let sent = false;
    try {
      pendingId ||= crypto.randomUUID();
      const reference = "FLOE-" + pendingId.slice(0, 13).toUpperCase();
      const response = await fetch("https://wqpjijgqjhzquncruvlc.supabase.co/rest/v1/feedback", {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": "application/json",
          "Prefer": "return=minimal",
          "apikey": "sb_publishable_W4uo9MWkuqqTV5D4_tJJTA_CSQ2A9WF",
        },
        body: JSON.stringify({
          id: pendingId,
          project: "Floe",
          message: reference + " | " + draft.subject + "\n\n" + draft.body,
          email: reply.value.trim() || null,
          page_url: location.origin + "/support",
        }),
      });
      if (response.status !== 201) throw Error("No receipt");
      sent = true;
      status.textContent = "Received. Keep ticket " + reference + " for follow-up.";
    } catch {
      status.textContent = "Delivery unconfirmed. Your draft is still here. Retry or use email.";
    } finally {
      controls.forEach(el => el.disabled = false);
      sending = false;
      send.disabled = sent;
      send.textContent = sent ? "Sent" : "Retry submission";
    }
  });
  $("#email-report").addEventListener("click", (event) => {
    event.preventDefault();
    const draft = report();
    if (!draft) return;
    const url = "mailto:" + address + "?subject=" + encodeURIComponent(draft.subject) +
      "&body=" + encodeURIComponent(draft.body);
    if (url.length > 1900) {
      status.textContent = "This draft is long. Copy the message and email it to " + address + ".";
      return;
    }
    status.textContent = "No email app? Copy the message and send it to " + address + ".";
    location.href = url;
  });
  $("[data-copy]").addEventListener("click", async () => {
    const draft = report();
    if (!draft) return;
    const content = draft.subject + "\n\n" + draft.body;
    try {
      await navigator.clipboard.writeText(content);
      status.textContent = "Copied. Send your message to " + address + ".";
    } catch {
      status.textContent = "Copy the selected text and email it to " + address + ".";
      manual.value = content;
      manual.hidden = false;
      manual.focus();
      manual.select();
    }
  });
}
