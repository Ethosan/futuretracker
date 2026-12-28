const el = id => document.getElementById(id);
const ua = navigator.userAgent;
const picker = el("browser");
function address() {
  el("address").textContent = (["chrome","chromium"].includes(picker.value) ? "chrome" : picker.value) + "://extensions";
  el("copy").textContent = "Copy address";
}
picker.onchange = address;
if (/Edg\//.test(ua)) picker.value="edge";
else if (navigator.brave?.isBrave) picker.value="brave";
address();
if (/Android|iPhone|iPad|Mobile/.test(ua) || !/Chrome\/|Chromium\//.test(ua)) {
  el("device").hidden = false;
  const share = el("share");
  share.hidden = false;
  if (!navigator.share) share.textContent = "Copy setup link";
  share.onclick = async () => {
    const url = "https://floejournal.com/extension";
    try {
      if (navigator.share) await navigator.share({title:"Floe Recorder",url});
      else { await navigator.clipboard.writeText(url); share.textContent = "Setup link copied"; }
    } catch (err) {
      if (err.name !== "AbortError") el("device").textContent = "Open " + url + " on your desktop.";
    }
  };
  el("device").textContent = "Use a desktop browser listed below for this ZIP. Copy this page’s link to your computer to continue.";
}
el("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("address").textContent);
    el("copy").textContent = "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(el("address"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    el("copy").textContent = "Copy selected text";
  }
};
let token, timer;
function check() {
  clearTimeout(timer);
  token=crypto.randomUUID();
  el("state").textContent="Checking this browser…";
  const current = token;
  const ping = () => {
    if (token === current) window.postMessage({journalPing:current},location.origin);
  };
  // The bridge starts at document_idle, sometimes after this page's first script.
  ping();
  setTimeout(ping, 250);
  setTimeout(ping, 900);
  timer=setTimeout(()=>{el("state").textContent="No reply yet. Refresh after installing, then check again."},1800);
}
window.addEventListener("message",e=>{
  if(e.source!==window || e.origin!==location.origin || !token || e.data?.journalPong!==token) return;
  clearTimeout(timer);
  token=null;
  el("state").textContent="Floe Recorder "+e.data.version+" detected in this browser.";
});
el("check").onclick=check;
check();
