(() => {
  if (
    globalThis.futurePanel ||
    !/(^|\.)(?:tradingview|tradovate)\.com$/i.test(location.hostname)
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
  article{width:min(282px,96vw);max-height:calc(100vh - 12px);overscroll-behavior:contain;overflow:auto;background:#111315;color:#f8f8f5;border:1px solid #42464b;border-radius:10px;padding:16px;font:13px/1.4 system-ui;box-shadow:0 12px 48px #16103f33;color-scheme:dark}
  header,section,footer{display:flex;gap:8px;align-items:center}
  header{touch-action:none;cursor:move;font-weight:700;letter-spacing:-.4px;font-size:15px}
  header span{color:#7cc0ff}
  button,input,select{font:600 13px system-ui;border:1px solid #494c4f;background:#1c1f22;color:#f8f8f5;border-radius:5px;padding:8px;width:100%}
  button{cursor:pointer;transition:background .15s}
  button:hover{filter:brightness(.94)}
  header button,figure #remove{margin-left:auto;width:28px;border:none;background:#27292d;padding:4px}
  section{margin-top:12px}
  section>*{flex:1;min-width:0}
  label{color:#bdc0c7;font-size:11px;font-weight:500}
  input,select{margin-top:4px;padding:8px 6px;font-variant-numeric:tabular-nums}
  input::-webkit-inner-spin-button{display:none}
  #Long[aria-pressed=true]{background:#163627;border-color:#91e3c4;color:#84f1bc}
  #Short[aria-pressed=true]{background:#381b1f;border-color:#ffaabb;color:#ff949d}
  footer{margin:14px 0 6px;color:#c3c6cc;font-size:12px}
  b{margin-left:auto;color:#f6f7f4}
  aside{background:#313338;height:6px;border-radius:8px;overflow:hidden}
  #send{margin-top:15px;background:#0b6fe8;border:none;color:#fff;padding:11px}
  figure{position:relative;margin:12px 0 0}
  figure #remove{position:absolute;top:6px;right:6px}
  img{width:100%;display:block;max-height:120px;object-fit:contain;background:#292b2e;border-radius:8px}
  #fold{margin-left:auto}#close{margin-left:0}
  article.compact{width:178px;padding:9px 12px}
  article.compact>:not(header){display:none}
  #edit{margin-top:6px;color:#9ed1ff}
  button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #9ed1ff}
  @media(prefers-reduced-motion:reduce){button{transition:none}}
  article{border-radius:18px;backdrop-filter:blur(18px);background:#152235f5}
  button,input{border-radius:10px}
  #symbol{margin-top:4px}
  .symbols{font-size:11px}
  dialog{border-radius:18px;border:1px solid #75899c55;background:#142238;color:inherit;width:min(310px,94vw)}
  dialog::backdrop{background:#07193355;backdrop-filter:blur(4px)}
  #symbols{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}
  #symbols [aria-pressed=true]{background:#0966d5;color:white}
  @media(prefers-color-scheme:light){
    article,dialog{color-scheme:light;background:#f5fafff5;color:#122940;border-color:#ccd9eb}
    button,input,header button,figure #remove{background:white;color:#173558;border-color:#bdcfe2}
    footer,label,b{color:#415a73}
    header span,#edit{color:#0865c7}
    #Long[aria-pressed=true]{background:#d2f8ea;color:#07654b}
    #Short[aria-pressed=true]{background:#ffe5e3;color:#a22630}
  }
  </style>
  <article aria-label="Floe journal">
  <header><span>⠿</span> Floe <button id="fold" aria-label="Collapse panel" aria-expanded="true">−</button><button id="close" aria-label="Close panel">×</button></header>
  <section><button id="Long">Long</button><button id="Short">Short</button></section>
  <section><div class="symbols">Instrument<input type="hidden" id="instrument" value="MNQ"><button id="symbol" aria-label="Choose instrument" aria-haspopup="dialog">MNQ &#9662;</button></div><label>Qty<input type="number" id="contracts" min="1" required value="1"></label></section>
  <section><label>Entry<input id="entry" type="number" min="0.01" step=".005"></label><label>Exit<input id="exit" type="number" min="0.01" step=".005"></label></section>
  <section><label>Stop<input id="stop" type="number" min="0.01" step=".005"></label><label>Target<input id="target" type="number" min="0.01" step=".005"></label></section>
  <footer>Risk / reward <b aria-live="polite">—</b></footer><aside></aside>
  <figure hidden><img alt="Visible tab preview"><button id="remove" aria-label="Remove snapshot">×</button><button id="edit">Edit snapshot</button></figure>
  <button id="send">Review in journal ↗</button>
  <dialog aria-label="Choose instrument"><div id="symbols"></div><button id="dismiss">Cancel</button></dialog>
  </article>`;
  const $ = (selector) => root.querySelector(selector);
  const chooser = $("dialog");
  $("#symbol").onclick = () => {
    chooser.showModal();
    $("#symbols [aria-pressed=true]").focus();
  };
  $("#dismiss").onclick = () => chooser.close();
  for (const name of ["MNQ","MES","MGC","M2K","MYM","MCL","NQ","ES","GC","RTY","YM","CL","SI","XAUUSD"]) {
    const button = document.createElement("button");
    button.textContent = name;
    button.setAttribute("aria-pressed", String(name === $("#instrument").value));
    button.onclick = () => {
      $("#symbols [aria-pressed=true]").setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      $("#symbol").textContent = name + " \u25be";
      $("#instrument").value = name;
      chooser.close();
      update();
    };
    $("#symbols").append(button);
  }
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
    if (!value) { original = annotations = null; }
    shot = value;
    $("figure").hidden = !shot;
    if (shot) $("img").src = shot;
    else $("img").removeAttribute("src");
  }
  let editor, original, annotations;
  function annotate() {
    if (!shot || editor) return;
    editor = globalThis.floeOverlay(root, original || shot, annotations, (result, state) => {
      editor = null;
      if (result) { annotations = state; preview(result); }
      fit();
    });
  }
  function fit() {
    if (!host.isConnected) return;
    if (host.offsetLeft + host.offsetWidth > innerWidth) {
      host.style.right = "auto";
      host.style.left = Math.max(0, innerWidth - host.offsetWidth) + "px";
    }
    host.style.top = Math.max(0, Math.min(host.offsetTop, innerHeight - host.offsetHeight)) + "px";
  }
  window.addEventListener("resize", fit);
  $("#fold").onclick = () => {
    const compact = $("article").classList.toggle("compact");
    $("#fold").textContent = compact ? "+" : "−";
    $("#fold").setAttribute("aria-label", compact ? "Expand panel" : "Collapse panel");
    $("#fold").setAttribute("aria-expanded", String(!compact));
    fit();
  };
  $("#edit").onclick = annotate;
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
      if (editor) { reply("editing"); return; }
      host.style.visibility = "hidden";
      setTimeout(() => (host.style.visibility = "visible"), 2500);
      requestAnimationFrame(() => requestAnimationFrame(() => reply(true)));
      return true;
    }
    if (!msg.showPanel) return;
    host.style.visibility = "visible";
    if (!host.isConnected) document.documentElement.append(host);
    if (msg.shot && !editor) {
      if ($("article").classList.contains("compact")) $("#fold").click();
      original = msg.shot;
      annotations = null;
      preview(msg.shot);
      annotate();
    }
    fit();
    $("#send").textContent = "Review in journal ↗";
    update();
    reply(true);
  });
})();
