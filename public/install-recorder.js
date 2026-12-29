const el = id => document.getElementById(id);
const ua = navigator.userAgent;
const picker = el("browser");
function installationSteps() {
  el("chosen").textContent = picker.selectedOptions[0].textContent;
  el("install-tip").textContent = {
    chrome: "Choose Add to Chrome, review the permissions and confirm.",
    edge: "Allow extensions from other stores if prompted, then choose Get or Add to Chrome and confirm.",
    brave: "Choose Add to Brave or Add to Chrome and confirm the permissions.",
    chromium: "If your build supports the Chrome Web Store, select Add to Chrome and confirm. Otherwise use Google Chrome."
  }[picker.value];
}
picker.onchange = installationSteps;
if (/Edg\//.test(ua)) picker.value="edge";
else if (navigator.brave?.isBrave) picker.value="brave";
installationSteps();

// Keep the native select for browsers without top-layer popovers.
const choose = el("choose"), list = el("browsers");
if (list.showPopover) {
  const options = [...picker.options];
  const entries = options.map((option, index) => {
    const item = document.createElement("button");
    item.setAttribute("role", "option");
    item.tabIndex = -1;
    const logo = new Image(24, 24);
    logo.src = "/pages/browsers/" + option.value + ".png";
    logo.alt = "";
    item.append(logo, option.textContent);
    item.onclick = () => {
      picker.selectedIndex = index;
      picker.dispatchEvent(new Event("change"));
      list.hidePopover();
      choose.focus({preventScroll:true});
    };
    list.append(item);
    return item;
  });
  function sync() {
    const index = picker.selectedIndex;
    const option = options[index];
    choose.querySelector("img").src = entries[index].querySelector("img").src;
    el("browser-name").textContent = option.textContent;
    el("short-name").textContent = option.dataset.short || option.textContent;
    choose.setAttribute("aria-label","Choose browser, " + option.textContent);
    entries.forEach((item,i) => item.setAttribute("aria-selected", String(i === index)));
  }
  const open = () => list.matches(":popover-open");
  function position() {
    if (!open()) return;
    const r = choose.getBoundingClientRect();
    const w = document.documentElement.clientWidth;
    const h = document.documentElement.clientHeight;
    const above = r.top, below = h - r.bottom;
    const up = below < list.scrollHeight + 26 && above > below;
    list.style.maxHeight = Math.max(64, (up ? above : below) - 20) + "px";
    list.style.left = Math.max(12, Math.min(r.left, w - list.offsetWidth - 12)) + "px";
    list.style.top = (up ? r.top - list.offsetHeight - 8 : r.bottom + 8) + "px";
  }
  function expand() {
    if (!open()) list.showPopover();
    position();
    entries[picker.selectedIndex].focus({preventScroll:true});
  }
  choose.setAttribute("popovertarget","browsers");
  list.addEventListener("beforetoggle", e => {
    choose.setAttribute("aria-expanded",String(e.newState === "open"));
  });
  list.ontoggle = () => { if (open()) expand(); };
  choose.onkeydown = e => {
    if (["ArrowDown","ArrowUp"].includes(e.key)) { e.preventDefault(); expand(); }
  };
  list.onkeydown = e => {
    if (e.key === "Tab") { list.hidePopover(); choose.focus({preventScroll:true}); return; }
    const i = entries.indexOf(document.activeElement);
    const target = { ArrowDown:i+1, ArrowUp:i-1, Home:0, End:entries.length-1 }[e.key];
    if (target == null) return;
    e.preventDefault();
    entries[(target + entries.length) % entries.length].focus();
  };
  window.addEventListener("resize",position);
  window.addEventListener("scroll",position,{passive:true});
  picker.addEventListener("change",sync);
  sync();
  picker.hidden = true;
  choose.hidden = list.hidden = false;
}
if (/Android|iPhone|iPad|Mobile/.test(ua) || !/Chrome\/|Chromium\//.test(ua)) {
  el("device").hidden = false;
  const share = el("share");
  share.hidden = false;
  if (!navigator.share) share.querySelector("span").textContent = "Copy setup link";
  share.onclick = async () => {
    const url = "https://floejournal.com/extension";
    try {
      if (navigator.share) await navigator.share({title:"Floe Recorder",url});
      else { await navigator.clipboard.writeText(url); share.querySelector("span").textContent = "Setup link copied"; }
    } catch (err) {
      if (err.name !== "AbortError") el("device").textContent = "Open " + url + " on your desktop.";
    }
  };
  el("device").textContent = "Open this link on your computer to install Recorder.";
}
let token, timer;
function check() {
  clearTimeout(timer);
  token=crypto.randomUUID();
  delete el("state").dataset.ready;
  el("next-step").hidden = true;
  el("trouble").hidden = true;
  el("state").textContent="Checking this browser…";
  const current = token;
  const ping = () => {
    if (token === current) window.postMessage({journalPing:current},location.origin);
  };
  // The bridge starts at document_idle, sometimes after this page's first script.
  ping();
  setTimeout(ping, 250);
  setTimeout(ping, 900);
  timer=setTimeout(()=>{
    el("state").textContent="Not detected yet";
    el("trouble").hidden = false;
  },1800);
}
window.addEventListener("message",e=>{
  if(e.source!==window || e.origin!==location.origin || !token || e.data?.journalPong!==token) return;
  clearTimeout(timer);
  token=null;
  el("trouble").hidden = true;
  el("state").dataset.ready = "";
  el("next-step").hidden = false;
  el("state").textContent="Recorder "+e.data.version+" connected";
});
// A busy browser may inject the bridge after the initial retries have finished.
const ready = new MutationObserver(() => {
  if (document.documentElement.dataset.tradeBridge === "ready") {
    ready.disconnect();
    check();
  }
});
if (!document.documentElement.dataset.tradeBridge)
  ready.observe(document.documentElement, {attributes:true,attributeFilter:["data-trade-bridge"]});
// A new installation injects the bridge on the next navigation.
let visitedStore = false;
el("store").addEventListener("click", () => { visitedStore = true; });
window.addEventListener("focus", () => {
  if (visitedStore) {
    visitedStore = false;
    location.reload();
  } else check();
});
el("check").onclick = () => location.reload();
check();
