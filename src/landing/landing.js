import { fundedGuide, ruleLinks } from "../app/ruleSources.js";
import { esc } from "../format.js";
// Floe landing page: scroll reveals, the size-today example, the rings, the looks switcher and the footer tape.
import "./landing.css";
import { FIRM_PRESETS } from "../app/presets.js";
import { dropBrokenBrand, firmMark, markTile } from "../app/marks.js";
import { futuresStatus, nySession, span, upcomingClosures, nyTime, nyClock } from "../app/market.js";
import { initLive } from "./live.js";
import { initSnow } from "./snow.js";

document.documentElement.classList.add("js");
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const money = (n) => "$" + Math.round(n).toLocaleString("en-US");

// Opening screen: hold it until the fonts and the first screen are ready, at most 1.8 s,
// and only briefly on a second visit in the same session. The hero reveals once it lifts.
const intro = $("[data-intro]");
if (intro && !still) {
  const html = document.documentElement;
  html.classList.add("intro-wait");
  let again = false;
  try { again = sessionStorage.getItem("floe-intro") === "1"; sessionStorage.setItem("floe-intro", "1"); } catch {}
  const t0 = performance.now();
  const ready = Promise.all([document.fonts?.ready, $("[data-hero-img]")?.decode?.().catch(() => {})]);
  const cap = new Promise((r) => setTimeout(r, 1800));
  Promise.race([ready, cap]).then(() => {
    const wait = Math.max(0, (again ? 250 : 950) - (performance.now() - t0));
    setTimeout(() => {
      intro.classList.add("done");
      html.classList.remove("intro-wait");
      setTimeout(() => intro.remove(), 650);
    }, wait);
  });
} else intro?.remove();
initSnow();

// Nav turns solid once the page moves.
const nav = $(".nav");
const onScroll = () => nav.classList.toggle("solid", scrollY > 24);
addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Reveal blocks as they come into view; count the stats up once.
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add("in");
    seen.unobserve(e.target);
    for (const dd of $$("[data-count]", e.target)) countUp(dd);
  }
}, { rootMargin: "0px 0px -8% 0px", threshold: .12 });
$$(".reveal").forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; seen.observe(el); });

function countUp(el) {
  const to = +el.dataset.count;
  if (still) return void (el.textContent = to);
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 900);
    el.textContent = Math.round(to * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// The statement lights up word by word as it scrolls past.
const words = $("[data-words]");
if (words) {
  words.innerHTML = words.textContent.split(" ").map((w) => `<span>${w}</span>`).join(" ");
  const spans = $$("span", words);
  const paint = () => {
    const r = words.getBoundingClientRect();
    const k = still ? 1 : Math.max(0, Math.min(1, (innerHeight * .82 - r.top) / (r.height + innerHeight * .35)));
    const lit = Math.round(k * spans.length);
    spans.forEach((s, i) => s.classList.toggle("on", i < lit));
  };
  addEventListener("scroll", paint, { passive: true });
  paint();
}

// Hero: a soft light follows the pointer and the phone tilts a little (desktop only).
const hero = $(".hero");
const phone = $("[data-tilt]");
if (hero && matchMedia("(hover: hover) and (min-width: 1021px)").matches && !still) {
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    hero.style.setProperty("--px", `${x * 100}%`);
    hero.style.setProperty("--py", `${y * 100}%`);
    phone.style.setProperty("--ry", `${-8 + (x - .5) * 10}deg`);
    phone.style.setProperty("--rx", `${4 - (y - .5) * 8}deg`);
  });
}
// Glass panels catch the light where the pointer is.
for (const g of $$(".glass")) {
  g.addEventListener("pointermove", (e) => {
    const r = g.getBoundingClientRect();
    g.style.setProperty("--lx", `${((e.clientX - r.left) / r.width) * 100}%`);
    g.style.setProperty("--ly", `${((e.clientY - r.top) / r.height) * 100}%`);
  });
}

// Segmented controls (role=radio): arrow keys move, click picks.
function seg(group, onPick) {
  const box = $(`[data-group="${group}"]`);
  if (!box) return;
  const btns = $$("button", box);
  const pick = (b, focus) => {
    btns.forEach((x) => { x.setAttribute("aria-checked", String(x === b)); x.tabIndex = x === b ? 0 : -1; });
    if (focus) b.focus();
    onPick(b.dataset.v);
  };
  btns.forEach((b) => {
    b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1;
    b.addEventListener("click", () => pick(b));
    b.addEventListener("keydown", (e) => {
      const i = btns.indexOf(b);
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); pick(btns[(i + 1) % btns.length], true); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); pick(btns[(i - 1 + btns.length) % btns.length], true); }
    });
  });
}

// Size today: contracts one full stop can take without passing the daily loss limit or the drawdown floor, capped by the firm.
// Example accounts only; the app uses each account's own balance, rules and trades.
const ACCOUNTS = [
  { name: "Tradeify 50K", room: 1077, dll: 1250, max: { MES: 40, MNQ: 40, MGC: 40 } },
  { name: "Lucid 50K", room: 1631, dll: 1200, max: { MES: 40, MNQ: 40, MGC: 40 } },
  { name: "Pace 100K", room: 3290, dll: 2000, max: { MES: 100, MNQ: 100, MGC: 100 } },
];
const PER_POINT = { MES: 5, MNQ: 2, MGC: 10 };
const size = { acct: 0, inst: "MES", stop: 6 };
const out = (k) => $(`[data-out="${k}"]`);
function drawSize() {
  const a = ACCOUNTS[size.acct];
  const risk = size.stop * PER_POINT[size.inst];
  const budget = Math.min(a.room, a.dll);
  const cap = a.max[size.inst];
  const n = Math.max(0, Math.min(cap, Math.floor(budget / risk)));
  const by = n === cap ? "max" : a.room <= a.dll ? "room" : "dll";
  out("n").textContent = n;
  out("sym").textContent = size.inst;
  out("stop").textContent = `${size.stop} point${size.stop === 1 ? "" : "s"}`;
  out("room").textContent = money(a.room);
  out("dll").textContent = money(a.dll);
  out("max").textContent = `${cap} ${size.inst}`;
  const tight = { room: "your drawdown room", dll: "the daily loss left", max: "the firm's contract limit" }[by];
  out("why").textContent = `One full stop costs ${money(risk)} a contract. Today the tighter limit is ${tight}.`;
  for (const k of ["room", "dll", "max"]) out(k).parentElement.classList.toggle("tight", k === by);
  const used = n * risk;
  out("used").textContent = `${money(used)} of ${money(budget)}`;
  out("bar").style.width = `${budget ? Math.min(100, (used / budget) * 100) : 0}%`;
  out("left").textContent = n === 0 ? "Even one contract would pass the limit. Sit this one out or tighten the stop." : `A full stop on every contract leaves ${money(budget - used)} before the limit.`;
}
seg("acct", (v) => { size.acct = +v; drawSize(); });
seg("inst", (v) => { size.inst = v; drawSize(); });
const stopIn = $('[data-in="stop"]');
stopIn?.addEventListener("input", () => { size.stop = +stopIn.value; drawSize(); });
if (out("n")) drawSize();

// Looks: switch the phone between the three looks.
const LOOKS = ["Aurora", "Ticker", "Desk"].map(name => ({
  src: `/landing/shots/compare-${name.toLowerCase()}.webp`,
  alt: `The Accounts screen in the ${name} look`,
}));
let lookTimer;
const lookImg = $("[data-look-img]");
const tabs = $$("[data-look]");
tabs.forEach((t, i) => {
  t.tabIndex = i === 0 ? 0 : -1;
  const show = (focus) => {
    tabs.forEach((x) => { x.setAttribute("aria-selected", String(x === t)); x.tabIndex = x === t ? 0 : -1; });
    if (focus) t.focus();
    const L = LOOKS[+t.dataset.look];
    clearTimeout(lookTimer);
    if (lookImg.getAttribute("src") === L.src) { lookImg.classList.remove("swap"); return; }
    lookImg.classList.add("swap");
    lookTimer = setTimeout(() => {
      lookImg.onload = () => lookImg.classList.remove("swap");
      lookImg.alt = L.alt;
      lookImg.src = L.src;
    }, still ? 0 : 200);
  };
  t.addEventListener("click", () => show());
  t.addEventListener("keydown", (e) => {
    const n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (n) { e.preventDefault(); tabs[(i + n + tabs.length) % tabs.length].click(); tabs[(i + n + tabs.length) % tabs.length].focus(); }
  });
});
// Preload the other looks once the page is idle.
(window.requestIdleCallback || setTimeout)(() => LOOKS.slice(1).forEach((L) => { const im = new Image(); im.src = L.src; }));

// The account picker and the landing page share one catalogue.
dropBrokenBrand();
const firmIcon = (id, size) => markTile(firmMark(id), size);
const firms = $("[data-firms]");
if (firms) {
  firms.innerHTML = FIRM_PRESETS.map(({ id, name }) =>
    `<li><button class="firm-badge" data-firm="${id}" aria-haspopup="dialog">
      ${firmIcon(id, 42)}<span>${esc(name)}</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>
    </button></li>`
  ).join("");
  const dialog = $(".firm-dialog");
  firms.addEventListener("click", e => {
    const id = e.target.closest("[data-firm]")?.dataset.firm;
    const firm = FIRM_PRESETS.find(f => f.id === id);
    if (!firm) return;
    $("[data-firm-content]").innerHTML = `
      <h2 id="firm-title">${firmIcon(id, 44)}${esc(firm.name)}</h2>
      <p>Choose a size to see funded terms. Verify your account details with the firm.</p>
      <p><a class="firm-rules-link" href="/rules/${esc(id)}">Every ${esc(firm.name)} rule, explained simply</a></p>
      ${firm.plans.map(p => `<section><h3>${esc(p.name)}</h3>
        ${fundedGuide(p)}
        ${ruleLinks(id, p.id)}</section>`).join("")}`;
    dialog.showModal();
    dialog.scrollTop = 0;
  });
}

// Footer tape, like a quote ticker, listing what's inside.
const tape = $("[data-tape]");
if (tape) {
  const items = ["Drawdown room", "Payout calendar", "Size limit today", "Copied trades", "Rule alerts", "Monday recap", "Habit tags", "Worst hours", "Cost per account", "Saved plans", "Day notes", "After-close check-in", "Time of day", "Session", "Setup", "Confidence"];
  const row = items.map(t => `<span>${t}</span>`).join("");
  tape.innerHTML = `<div>${row}</div>`.repeat(4);
}
initLive({ $, $$, still, money, seg, firmIcon, futuresStatus, nySession, span, upcomingClosures, nyTime, nyClock });
const ver = $("[data-version]");
if (ver) ver.textContent = `Version ${__APP_VERSION__}`;
const androidPhone = /Android/i.test(navigator.userAgent);
const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installDialog = document.querySelector("#android-install");
if (androidPhone) {
  for (const link of document.querySelectorAll("[data-open-journal]")) {
    link.href = "/download/floe.apk";
    link.download = "floe.apk";
    link.textContent = "Download Android APK";
  }
  for (const link of document.querySelectorAll("[data-android-info]")) {
    link.textContent = "Install help";
  }
  const note = document.querySelector(".hero-copy .fine");
  note.textContent = "Android 8 or later. Open the downloaded file and tap Install. Your journal starts empty on this phone.";
} else if (!appleMobile && typeof installDialog?.showModal === "function") {
  for (const link of document.querySelectorAll("[data-android-info]")) {
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      installDialog.showModal();
    });
  }
}

import { sample, featured, sampleRules } from "../app/sample.js";
import { cardFacts, paintCard } from "../app/card.js";
import { usd0 } from "../app/ui.js";

const net = rows => rows.reduce((total, t) => total + t.netPnl, 0);
const losses = sample.filter(t => t.mistake === "Chased entry");
$("[data-insight]").textContent = `A pullback earned ${usd0(featured.netPnl)}. Chasing the breakout cost ${usd0(-net(losses))} across ${losses.length} of ${sample.length} trades. See where the session ended.`;
const panel = $("[data-sample]");
const canvas = document.createElement("canvas");
canvas.width = 1920;
canvas.height = 1080;
canvas.setAttribute("aria-label", "Sample trade card for " + featured.instrument);
const background = new Image(), logo = new Image();
background.src = "/card-art/apex.webp";
logo.src = "/icon-192.png";
Promise.all([background.decode(), logo.decode()]).then(() =>
  paintCard(canvas, cardFacts(featured, true), { background, logo, wide: true, name: "", shade: 18 }));
const sessionNet = net(sample);
const target = sampleRules.minPayout;
const dateLabel = new Date(featured.date + "T00:00:00Z").toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const resultClass = value => value < 0 ? "negative" : "positive";

function accountSummary() {
  return `<div class="session-account">
    <header><b>${esc(featured.account)}</b><span>Sample rules</span></header>
    <div class="session-figures">
      <div>Drawdown room<strong>${usd0(sampleRules.dd + sessionNet)}</strong></div>
      <div>Net profit<strong class="${resultClass(sessionNet)}">${usd0(sessionNet, true)}</strong></div>
    </div>
    <div class="session-progress">
      <div><b>Payout minimum</b><b>${usd0(target)}</b></div>
      <progress aria-label="Profit toward payout minimum" value="${Math.max(0, sessionNet)}" max="${target}"></progress>
      <div><span>${usd0(Math.max(0, target - sessionNet))} to go</span><span>${Math.round(100 * sessionNet / target)}%</span></div>
    </div>
  </div>`;
}

// Plot the running result after each close, starting at break-even.
function sessionCurve() {
  const totals = [0];
  for (const trade of sample) totals.push(totals.at(-1) + trade.netPnl);
  const high = Math.max(...totals);
  const range = high - Math.min(...totals) || 1;
  const points = totals.map((value, i) => [4 + i * 108 / sample.length, 5 + (high - value) * 32 / range]);
  return `<svg class="session-curve" viewBox="0 0 116 42" role="img"
    aria-label="Cumulative net profit after each trade: ${totals.slice(1).map(v => usd0(v, true)).join(", ")}">
    <path d="M0 ${points[0][1]}h116" stroke="#b8c8d8" stroke-dasharray="3 3"/>
    <polyline points="${points.join(" ")}" stroke="currentColor" stroke-width="2.5" fill="none"/>
    ${points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="white" stroke="currentColor" stroke-width="2"/>`).join("")}
  </svg>`;
}

function tradeReview() {
  return `<div class="session-review">
    <header>
      <div><b>${dateLabel}</b><span>Chicago time</span></div>
      ${sessionCurve()}
      <div><b class="${resultClass(sessionNet)}">${usd0(sessionNet, true)}</b><span>Session net</span></div>
    </header>
    ${sample.map(t => `<a href="/app?demo&session=${t.id}#trades">
      <time>${t.entryTime}</time>
      <span>${esc(t.mistake || t.strat)}</span>
      <b class="${resultClass(t.netPnl)}">${usd0(t.netPnl, true)}</b>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg>
    </a>`).join("")}
  </div>`;
}

function showSession(step) {
  for (const button of $$("[data-step]", $(".session-nav"))) {
    button.setAttribute("aria-pressed", button.dataset.step === step);
  }
  if (step === "0") panel.replaceChildren(canvas);
  else panel.innerHTML = step === "1" ? accountSummary() : tradeReview();
}
$(".session-nav").onclick = e => { if (e.target.dataset.step) showSession(e.target.dataset.step); };
showSession("0");
