const el = id => document.getElementById(id);
const ua = navigator.userAgent;
const picker = el("browser");
function address() {
  el("address").textContent = (["chrome","chromium"].includes(picker.value) ? "chrome" : picker.value) + "://extensions";
  el("chosen").textContent = picker.selectedOptions[0].textContent;
  el("copy-text").textContent = "Copy";
  delete el("copy").dataset.copied;
}
picker.onchange = address;
if (/Edg\//.test(ua)) picker.value="edge";
else if (navigator.brave?.isBrave) picker.value="brave";
address();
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
el("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("address").textContent);
    el("copy-text").textContent = "Copied";
    el("copy").dataset.copied = "";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(el("address"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    el("copy-text").textContent = "Selected";
  }
};
let token, timer;
function check() {
  clearTimeout(timer);
  token=crypto.randomUUID();
  delete el("state").dataset.ready;
  el("state").textContent="Checking this browser…";
  const current = token;
  const ping = () => {
    if (token === current) window.postMessage({journalPing:current},location.origin);
  };
  // The bridge starts at document_idle, sometimes after this page's first script.
  ping();
  setTimeout(ping, 250);
  setTimeout(ping, 900);
  timer=setTimeout(()=>{el("state").textContent="Not detected yet"},1800);
}
window.addEventListener("message",e=>{
  if(e.source!==window || e.origin!==location.origin || !token || e.data?.journalPong!==token) return;
  clearTimeout(timer);
  token=null;
  el("state").dataset.ready = "";
  el("state").textContent="Recorder "+e.data.version+" connected";
});
el("check").onclick=check;
check();
