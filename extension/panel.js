(() => {
  if (
    globalThis.futurePanel ||
    !/(^|\.)tradingview\.com$/i.test(location.hostname)
  )
    return;
  globalThis.futurePanel = true;
  const host = document.createElement("div");
  host.style.cssText =
    "all:initial;position:fixed!important;right:min(52px,2vw);top:74px;z-index:2147483647!important";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
  <style>
  *{box-sizing:border-box}
  article{width:min(282px,96vw);max-height:90vh;overflow:auto;background:#fff;color:#201e34;border:1px solid #dfdbee;border-radius:18px;padding:16px;font:13px/1.4 system-ui;box-shadow:0 12px 48px #16103f33;color-scheme:light}
  header,section,footer{display:flex;gap:8px;align-items:center}
  header{touch-action:none;cursor:move;font-weight:700;letter-spacing:-.4px;font-size:15px}
  header span{color:#6749cd}
  button,input,select{font:600 13px system-ui;border:1px solid #dedbec;background:white;color:#29263e;border-radius:9px;padding:8px;width:100%}
  button{cursor:pointer;transition:background .15s}
  button:hover{filter:brightness(.94)}
  header button,figure button{margin-left:auto;width:28px;border:none;background:#f4f2fa;padding:4px}
  section{margin-top:12px}
  section>*{flex:1;min-width:0}
  label{color:#68637d;font-size:11px;font-weight:500}
  input,select{margin-top:4px;padding:8px 6px;font-variant-numeric:tabular-nums}
  input::-webkit-inner-spin-button{display:none}
  #Long[aria-pressed=true]{background:#ddf8ee;border-color:#91e3c4;color:#086947}
  #Short[aria-pressed=true]{background:#ffebef;border-color:#ffaabb;color:#b72747}
  footer{margin:14px 0 6px;color:#655f7c;font-size:12px}
  b{margin-left:auto;color:#242036}
  aside{background:#edeaf6;height:6px;border-radius:8px;overflow:hidden}
  #send{margin-top:15px;background:#6443cf;border:none;color:white;padding:11px}
  figure{position:relative;margin:12px 0 0}
  figure button{position:absolute;top:6px;right:6px}
  img{width:100%;display:block;max-height:120px;object-fit:contain;background:#f3f1fa;border-radius:8px}
  </style>
  <article aria-label="FutureTracker journal">
  <header><span>⠿</span> FutureTracker <button id="close" aria-label="Close panel">×</button></header>
  <section><button id="Long">Long</button><button id="Short">Short</button></section>
  <section><label>Instrument<select id="instrument"><option>MNQ</option><option>MES</option><option>MGC</option><option>XAUUSD</option></select></label><label>Qty<input type="number" id="contracts" min="1" required value="1"></label></section>
  <section><label>Entry<input id="entry" type="number" min="0.01" step=".01"></label><label>Exit<input id="exit" type="number" min="0.01" step=".01"></label></section>
  <section><label>Stop<input id="stop" type="number" min="0.01" step=".01"></label><label>Target<input id="target" type="number" min="0.01" step=".01"></label></section>
  <footer>Risk / reward <b aria-live="polite">—</b></footer><aside></aside>
  <figure hidden><img alt="Visible tab preview"><button id="remove" aria-label="Remove snapshot">×</button></figure>
  <button id="send">Review in journal ↗</button>
  </article>`;
  const $ = (selector) => root.querySelector(selector);
  const fields = [...root.querySelectorAll("input,select")];
  let dir = "Long",
    shot = null;
  function update() {
    for (const side of ["Long", "Short"])
      $("#" + side).setAttribute("aria-pressed", dir === side);
    const sign = dir === "Long" ? 1 : -1;
    const entry = +$("#entry").value,
      stop = +$("#stop").value,
      target = +$("#target").value;
    const risk = (entry - stop) * sign,
      reward = (target - entry) * sign;
    const valid = entry && stop && target && risk > 0 && reward > 0;
    $("b").textContent = valid
      ? "1 : " + (reward / risk).toFixed(2)
      : entry && stop && target
        ? "Check levels"
        : "—";
    $("aside").style.background = valid
      ? "linear-gradient(90deg,#ed607d " +
        (100 * risk) / (risk + reward) +
        "%,#25bc90 0)"
      : "";
  }
  for (const side of ["Long", "Short"])
    $("#" + side).onclick = () => {
      dir = side;
      update();
    };
  root.addEventListener("input", update);
  for (const name of [
    "keydown",
    "keyup",
    "keypress",
    "pointerdown",
    "mousedown",
    "click",
    "wheel",
    "paste",
    "input",
  ])
    root.addEventListener(name, (e) => e.stopPropagation());
  const handle = $("header");
  handle.onpointerdown = (e) => {
    if (e.target.closest("button")) return;
    const dx = e.clientX - host.offsetLeft,
      dy = e.clientY - host.offsetTop;
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove = (e) => {
      host.style.left =
        Math.max(0, Math.min(innerWidth - host.offsetWidth, e.clientX - dx)) +
        "px";
      host.style.right = "auto";
      host.style.top =
        Math.max(0, Math.min(innerHeight - host.offsetHeight, e.clientY - dy)) +
        "px";
    };
  };
  handle.onlostpointercapture = () => (handle.onpointermove = null);
  function preview(value) {
    shot = value;
    $("figure").hidden = !shot;
    if (shot) $("img").src = shot;
    else $("img").removeAttribute("src");
  }
  $("#remove").onclick = () => preview(null);
  $("#close").onclick = () => {
    host.remove();
    preview(null);
  };
  $("#send").onclick = async (e) => {
    if (!e.isTrusted || !fields.every((el) => el.reportValidity())) return;
    const btn = e.currentTarget;
    btn.disabled = true;
    const chartPlan = {
      dir,
      shot,
      ...Object.fromEntries(fields.map((el) => [el.id, el.value])),
    };
    const ok = await chrome.runtime
      .sendMessage({ chartPlan })
      .catch(() => false);
    btn.disabled = false;
    if (ok) {
      $("#close").click();
      for (const el of fields)
        if (el.id !== "instrument" && el.id !== "contracts") el.value = "";
      update();
    } else btn.textContent = "Try again without snapshot";
  };
  chrome.runtime.onMessage.addListener((msg, _, reply) => {
    if (msg.hideForSnapshot && host.isConnected) {
      host.style.visibility = "hidden";
      setTimeout(() => (host.style.visibility = "visible"), 2500);
      requestAnimationFrame(() => requestAnimationFrame(() => reply(true)));
      return true;
    }
    if (!msg.showPanel) return;
    host.style.visibility = "visible";
    if (!host.isConnected) document.documentElement.append(host);
    if (msg.shot) preview(msg.shot);
    if (host.offsetLeft + host.offsetWidth > innerWidth)
      host.style.left = Math.max(0, innerWidth - host.offsetWidth) + "px";
    host.style.top =
      Math.max(0, Math.min(host.offsetTop, innerHeight - host.offsetHeight)) +
      "px";
    $("#send").textContent = "Review in journal ↗";
    update();
    reply(true);
  });
})();
