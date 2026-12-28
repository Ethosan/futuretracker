import {captureNotice,onCaptureChange} from "./capture-health.js";
import { tradingToday } from "./market.js";
/* global __APP_VERSION__ */
// Floe: start-up, navigation and the shell around each screen.
import "./app.css";
import "./looks.css";
import { startLooks } from "./looks.js";
import { startSideScroll } from "./side-scroll.js";
import { paintBackdrop } from "./backdrop.js";
import { app, initApp, isConfigured, loadAll, onChange, makeMeta } from "./store.js";
import { saveConfig, getStore, clearSyncData } from "../state.js";
import { cloudAvailable } from "../stores/cloud.js";
import { getToken, tokenExpired } from "../google/auth.js";
import { findOrCreateSpreadsheet } from "../google/sheets.js";
import { icon, toast } from "./ui.js";
import { renderTrades, openTradeDetail, shareTrade } from "./views/journal.js";
import { renderHome } from "./views/home.js";
import { renderAccounts, renderAccount } from "./views/accounts.js";
import { renderInsights } from "./views/insights.js";
import { renderConnections } from "./views/connections.js";
import { renderSettings } from "./views/settings.js";
import { renderMoney } from "./views/money.js";
import { openTradeSheet } from "./sheets/trade.js";
import { openAccountSheet } from "./sheets/account.js";
import { openFilterSheet } from "./sheets/filters.js";
import { setFilters } from "./store.js";
import { startReceiver } from "./receiver.js";
import { extensionLink, receiveChartDraft } from "./extension-link.js";
import { maybeCheckin } from "./sheets/checkin.js";
import { checkAlerts } from "./alerts.js";
import { startWidgetLink } from "./widgets.js";
import { dropBrokenBrand } from "./marks.js";
dropBrokenBrand();

// Links from the extension open here, in the same layout as everything else.
const linked = extensionLink(location.href);
if (linked) history.replaceState(null, "", linked);
const OLD_HASH = { "#heatmap": "#today", "#log-trade": "#today", "#trade-log": "#trades", "#stats": "#insights", "#charts": "#insights", "#review": "#insights", "#finance": "#accounts" };
if (OLD_HASH[location.hash]) history.replaceState(null, "", location.pathname + location.search + OLD_HASH[location.hash]);

// Home sits in the middle of the phone's tab bar; the sidebar lists it first.
const TABS = [
  { id: "trades", label: "Trades", icon: "trades" },
  { id: "accounts", label: "Accounts", icon: "accounts" },
  { id: "today", label: "Home", icon: "home" },
  { id: "insights", label: "Insights", icon: "insights" },
  { id: "settings", label: "More", icon: "more", side: "Settings", sideIcon: "settings" },
];
const SIDE = [TABS[2], TABS[0], TABS[1], TABS[3], {id:"connections",label:"Connections",icon:"sync"}, TABS[4]];

initApp();
const root = document.getElementById("app");

// The old light and dark switch is gone: a look (see looks.js) decides that now.
document.documentElement.dataset.theme = "light";
startLooks();
startSideScroll();
paintBackdrop();

// The soft light in the background follows the pointer on desktop, gently.
const backdrop = document.createElement("div");
backdrop.className = "backdrop";
backdrop.innerHTML = '<i class="light"></i>';
document.body.prepend(backdrop);
let glowFrame = 0;
addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType !== "mouse" || glowFrame) return;
    glowFrame = requestAnimationFrame(() => {
      backdrop.style.setProperty("--mx", e.clientX + "px");
      backdrop.style.setProperty("--my", e.clientY + "px");
      glowFrame = 0;
    });
  },
  { passive: true },
);

function shell() {
  root.innerHTML = `
    <div class="shell">
      <nav class="sidebar" aria-label="Main">
        <div class="brand"><img src="icon-192.png" alt=""> Floe</div>
        ${SIDE.map((t) => `<a class="side-link" href="#${t.id}" data-tab="${t.id}">${icon(t.sideIcon || t.icon)}${t.side || t.label}</a>`).join("")}
        <div class="spacer"></div>
        <button class="btn primary block" data-new-trade>${icon("plus", 'style="width:18px;height:18px"')} Log trade</button>
        ${app.demo ? `<a class="btn block" style="margin-top:8px" href="/app">Leave demo</a>` : ""}
      </nav>
      <main class="main" id="view" tabindex="-1"></main>
      <nav class="tabbar" aria-label="Main">${TABS.map((t) => `<a class="tab${t.id === "today" ? " home" : ""}" href="#${t.id}" data-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></a>`).join("")}</nav>
      <button class="fab" data-new-trade aria-label="Log a trade">${icon("plus")}</button>
    </div>
    <div class="banner update-banner" id="update-banner" hidden><span class="grow">A new version is ready.</span><button class="btn small primary" id="update-btn">Reload</button></div>`;
}

let stillRender = false;
function refreshNotice(){
  const link=document.querySelector("[data-capture-notice]");
  if(!link)return;
  link.hidden=!captureNotice();
  link.textContent=captureNotice();
}
function route() {
  const hash = location.hash.slice(1) || "today";
  let [name, arg] = hash.split("/");
  if (name === "home") name = "today";
  const view = document.getElementById("view");
  if (!view) return;
  const tab = name === "account" || name === "money" ? "accounts" : name;
  for (const a of document.querySelectorAll("[data-tab]")) {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  if (!app.loaded) {
    view.innerHTML = `<div class="skeleton" aria-label="Loading your journal"><i class="big"></i><i></i><i></i><i></i></div>`;
    return;
  }
  // A fresh section each time, so a screen's listeners never pile up.
  const section = document.createElement("section");
  if (stillRender) section.className = "still";
  view.replaceChildren(section);
  if (name === "trades") renderTrades(section);
  else if (name === "accounts") {
    renderAccounts(section);
    if (arg === "new") {
      history.replaceState(null, "", "#accounts");
      openAccountSheet(null, (a) => (location.hash = "#account/" + a.id));
    }
  } else if (name === "account") renderAccount(section, arg);
  else if (name === "insights") renderInsights(section, arg);
  else if (name === "connections") renderConnections(section,arg);
  else if (name === "settings") renderSettings(section, arg);
  else if (name === "money") renderMoney(section);
  else renderHome(section);
  const fab = document.querySelector(".fab");
  if (fab) fab.hidden = name === "settings" || name === "connections";
  if (!stillRender) reveal(section);
}

// Blocks below the fold fade up as they come into view. Data redraws skip this.
let io = null;
function reveal(section) {
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  io ||= new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  const fold = innerHeight;
  let i = 0;
  for (const el of section.querySelectorAll(":scope > .card, :scope > .grid, :scope > .list, :scope > h2.section, :scope > .year, :scope > div > .list")) {
    if (el.getBoundingClientRect().top < fold) continue;
    el.classList.add("rv");
    el.style.setProperty("--d", (i++ % 3) * 60 + "ms");
    io.observe(el);
  }
}

let lastHash = location.hash;
addEventListener("hashchange", () => {
  const changedScreen = location.hash.split("/")[0] !== lastHash.split("/")[0] || location.hash !== lastHash;
  lastHash = location.hash;
  route();
  if (changedScreen) scrollTo(0, 0);
});
// Data changes redraw the screen in place, without the entrance animation.
onChange(() => {
  if (document.querySelector("#view .connections") && location.hash.split("/")[0]==="#connections") return;
  const y = scrollY;
  stillRender = true;
  route();
  stillRender = false;
  scrollTo(0, y);
});

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-new-trade]")) openTradeSheet();
  const ct = e.target.closest("[data-copy-toggle]");
  if (ct) {
    const box = ct.closest(".copy-item");
    box.classList.toggle("open");
    ct.setAttribute("aria-expanded", String(box.classList.contains("open")));
  }
  if (e.target.closest("[data-retry]")) loadAll().then(() => toast("Synced")).catch(() => toast("Still can't reach your sheet", true));
  const share = e.target.closest("[data-share-id]");
  if (share) {
    shareTrade(share.dataset.shareId);
    return;
  }
  const tr = e.target.closest("[data-trade]");
  if (tr && !e.target.closest("dialog")) openTradeDetail(tr.dataset.trade);
  else if (tr) {
    tr.closest("dialog")?.close();
    setTimeout(() => openTradeDetail(tr.dataset.trade), 60);
  }
  if (e.target.closest("[data-open-filter]")) openFilterSheet();
  const r = e.target.closest("[data-range]");
  if (r) setFilters({ range: r.dataset.range });
  const g = e.target.closest("[data-gamble-v]");
  if (g) setFilters({ gamble: g.dataset.gambleV });
  if (e.target.closest("[data-signin]"))
    getToken({ interactive: true })
      .then(loadAll)
      .catch(() => toast("Sign-in didn't finish.", true));
});

addEventListener("tj2:redraw", () => {
  stillRender = true;
  route();
  stillRender = false;
});

// A small (i) shows its note; the date chip sets the range.
document.addEventListener("click", (e) => {
  const i = e.target.closest("[data-info]");
  if (i) toast(i.dataset.info);
});
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-range-select]")) {
    if (e.target.value === "custom") openFilterSheet();
    else setFilters({ range: e.target.value });
  }
});

// Keyboard: N for a new trade on desktop.
addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector("dialog[open]") && !/input|textarea|select/i.test(document.activeElement?.tagName)) {
    e.preventDefault();
    openTradeSheet();
  }
});

function onboarding() {
  root.innerHTML = `<div class="onboard main">
    <img src="icon-192.png" alt="">
    <h1>Floe</h1>
    <p class="muted">Where should your journal live?</p>
    <div class="list">
      ${cloudAvailable() ? `<button class="item" data-setup="cloud"><div class="grow"><div class="title">Floe cloud</div><div class="meta">Every device, sign in with Google</div></div>${icon("chev", 'class="chev"')}</button>` : ""}
      <button class="item" data-setup="google"><div class="grow"><div class="title">Google Drive</div><div class="meta">Your own sheet</div></div>${icon("chev", 'class="chev"')}</button>
      <button class="item" data-setup="local"><div class="grow"><div class="title">This device only</div><div class="meta">Private</div></div>${icon("chev", 'class="chev"')}</button>
      <a class="item" href="/classic.html"><div class="grow"><div class="title">Apps Script sheet</div><div class="meta">Classic view</div></div>${icon("chev", 'class="chev"')}</a>
      <a class="item" href="/app?demo"><div class="grow"><div class="title">Look around first</div><div class="meta">Demo</div></div>${icon("chev", 'class="chev"')}</a>
    </div>
    <p class="form-error" id="setup-error" hidden></p>
  </div>`;
  root.onclick = async (e) => {
    const how = e.target.closest("[data-setup]")?.dataset.setup;
    if (!how) return;
    try {
      if (how === "local") saveConfig({ mode: "local" });
      else if (how === "cloud") {
        await getToken({ interactive: true });
        clearSyncData();
        saveConfig({ mode: "cloud" });
      } else {
        await getToken({ interactive: true });
        const { spreadsheetId } = await findOrCreateSpreadsheet({ getToken, onExpired: tokenExpired });
        saveConfig({ mode: "google", spreadsheetId });
        await getStore().ensureHeaders();
      }
      root.onclick = null;
      start();
    } catch (err) {
      const el = document.getElementById("setup-error");
      el.textContent = err.name === "NeedsSignIn" ? "Google sign-in didn't finish. Try again." : err.message;
      el.hidden = false;
    }
  };
}

async function start() {
  makeMeta();
  document.addEventListener("trade-saved", e => openTradeDetail(e.detail));
  shell();
  route();
  try {
    await loadAll();
    if (app.demo) {
      const id = new URLSearchParams(location.search).get("session");
      if (id) openTradeDetail(id === "trade" ? "session-2" : id);
      else if (!location.hash) location.hash = "trades";
    }
  } catch (err) {
    app.loaded = true;
    app.loadError = err.message;
    route();
  }
  startReceiver({ toast });
  const drafting = !app.demo && new URLSearchParams(location.search).has("draft");
  if (drafting) receiveChartDraft({ toast, open: (fill) => openTradeSheet(null, { fill }) });
  // After New York's close, a short check-in on the day (once a day, only if you traded).
  if (!app.demo && !drafting && /^#?(today|home)?$/.test(location.hash)) setTimeout(() => !document.querySelector("dialog[open]") && maybeCheckin(), 900);
  checkAlerts();
  onChange(checkAlerts);
  onCaptureChange(()=>{refreshNotice();checkAlerts()});
  // Roll the session forward even when a trader leaves the dashboard open.
  let session=tradingToday();
  function refreshSession(){
    if(document.hidden || !app.loaded)return;
    const day=tradingToday();
    if(day!==session && !document.querySelector("dialog[open]")){
      if(["","#home","#today","#accounts"].includes(location.hash) || location.hash.startsWith("#account/")){
        if(document.activeElement?.matches("input,textarea,select") || document.querySelector("[data-sim]:not([hidden])")){checkAlerts();return}
        route();
      }
      session=day;
    }
    checkAlerts();
  }
  document.addEventListener("visibilitychange",refreshSession);
  setInterval(refreshSession,60000);
  if (!app.demo) startWidgetLink(() => app, onChange);
}

if (isConfigured()) start();
else onboarding();

// Offline support and updates.
if ("serviceWorker" in navigator && !location.hostname.includes("localhost")) {
  addEventListener("load", async () => {
    const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (!reg) return;
    let reloading = false;
    const offer = (worker) => {
      const b = document.getElementById("update-banner");
      if (!b) return;
      b.hidden = false;
      document.getElementById("update-btn").onclick = () => {
        reloading = true;
        worker.postMessage("skip-waiting");
      };
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      w?.addEventListener("statechange", () => w.state === "installed" && navigator.serviceWorker.controller && offer(w));
    });
    navigator.serviceWorker.addEventListener("controllerchange", () => reloading && location.reload());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        reg.update().catch(() => {});
        if (app.loaded && !document.querySelector("dialog[open]")) loadAll().catch(() => {});
      }
    });
  });
}
export const version = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "";
