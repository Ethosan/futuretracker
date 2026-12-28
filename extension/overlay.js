// A frozen tab has a stable coordinate system even on a chart drawn entirely in WebGL.
globalThis.floeOverlay = function (root, shot, state, finish) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Annotate frozen snapshot");
  dialog.innerHTML = `<style>
  dialog{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:#080e18;color:#f1f6ff;font:14px/1.4 system-ui;color-scheme:dark}
  dialog [hidden]{display:none!important}
  dialog canvas{display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}
  dialog nav,dialog form,.layers,.hint{position:absolute;background:#101a29f7;border:1px solid #405067;border-radius:14px;box-shadow:0 6px 32px #03081355;padding:6px}
  dialog nav,dialog form,.layer{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
  dialog nav{left:12px;top:12px;max-width:calc(100% - 24px);max-height:70vh;overflow:auto}
  dialog button,dialog input{width:auto;margin:0;min-height:36px;padding:8px 10px;background:transparent;color:#e1ecfa;border:0;border-radius:8px;font:600 13px system-ui;cursor:pointer}
  [data-contrast]{display:flex;align-items:center;gap:2px;padding:2px;background:#060e18;border-radius:10px;color:#bad2eb;font-size:12px}
  [data-contrast] span{padding:0 6px}
  [data-contrast] button{padding:6px 8px;min-height:32px}
  dialog button:hover{background:#2b3b52}dialog button:disabled{opacity:.44;cursor:default}
  dialog button[aria-pressed=true],dialog button[data-apply]{background:#abd6ff;color:#0b2136}
  dialog [data-grip]{touch-action:none;cursor:move;color:#b6d9ff;padding:8px;user-select:none}
  .layers{right:14px;bottom:60px;width:min(310px,94vw);max-height:55vh;overflow:auto;padding:12px}
  .layers .layer{border-top:1px solid #314054;flex-wrap:nowrap;padding-top:4px;margin-top:4px}
  .layer label{flex:1;display:flex;align-items:center;gap:7px;font-size:13px;overflow-wrap:anywhere;color:white}
  dialog input[type=checkbox]{accent-color:#a1ceff}
  .hint,dialog form{bottom:12px;left:50%;transform:translateX(-50%);width:max-content;max-width:95%;padding:8px 14px;font-size:13px;text-align:center}
  .hint{pointer-events:none}.hint strong{color:#a7d4ff}
  dialog form input{background:#080e18;width:min(310px,62vw);cursor:text}
  </style>
  <canvas aria-label="Captured tab"></canvas>
  <nav aria-label="Snapshot tools">
    <span data-grip title="Drag toolbar">⠿ Floe</span>
    <button data-tool="Pan">Pan</button><button data-tool="Entry">Entry</button><button data-tool="Exit">Exit</button>
    <button data-tool="Risk">Risk / reward</button><button data-tool="Note">Note</button>
    <button data-less aria-label="Zoom out">−</button><button data-fit>Fit</button><button data-more aria-label="Zoom in">+</button>
    <div data-contrast role="group" aria-label="Chart background">
      <span>Chart</span><button data-tone="auto" title="Match the chart under each mark">Auto</button>
      <button data-tone="light">Light</button><button data-tone="dark">Dark</button>
    </div>
    <button data-list>Objects</button><button data-hide>Hide</button><button data-undo>Undo</button>
    <button data-save>Save PNG</button><button data-apply>Attach</button><button data-close aria-label="Cancel edits">Cancel</button>
  </nav>
  <div class="layers" hidden><button data-done>Done</button><div data-items></div></div>
  <div class="hint"><strong>Frozen snapshot</strong> · <span role="status"></span></div>
  <form hidden><input required maxlength="64" placeholder="Add a note" aria-label="Note text" autocomplete="off"><button>Add</button><button type="button" data-cancel>Cancel</button></form>`;
  root.append(dialog);
  const $ = s => dialog.querySelector(s);
  const canvas = $("canvas"), image = new Image(), nav = $("nav"), form = $("form");
  let zoom = 1, dx = 0, dy = 0, scale, ox, oy, drag, mode = "Pan", shown = true;
  const objects = structuredClone(state?.objects || []), points = [], past = [];
  shown = state?.shown ?? true;
  let moving;
  const status = text => $('[role="status"]').textContent = text;
  const W = () => image.naturalWidth, H = () => image.naturalHeight;
  // Sample the untouched capture once. Zoom, overlapping marks and exports
  // must never change the background used to choose a colour.
  const sample = document.createElement("canvas").getContext("2d", {willReadFrequently:true});
  let tone = state?.tone || "auto";
  const buttons = nav.querySelectorAll("[data-tone]");
  function selectTone(next) {
    tone = next;
    for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.tone === tone);
    paint();
  }
  for (const button of buttons) button.onclick = () => selectTone(button.dataset.tone);
  function lightAt(x,y) {
    if (tone !== "auto") return tone === "light";
    const w = sample.canvas.width, h = sample.canvas.height;
    const left = Math.max(0, Math.min(w-3, Math.floor(x*w/W())-1));
    const top = Math.max(0, Math.min(h-3, Math.floor(y*h/H())-1));
    const {data} = sample.getImageData(left,top,3,3);
    let light = 0;
    for (let i=0; i<data.length; i+=4) {
      if (.213*data[i]+.715*data[i+1]+.072*data[i+2] >= 136) light++;
    }
    return light >= 5;
  }
  function draw(ctx, preview) {
    ctx.drawImage(image,0,0);
    if (!shown) return;
    const u = Math.max(1,W()/1500);
    ctx.font = "bold " + 16*u + "px system-ui";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 2*u;
    function stroke(color,light) {
      ctx.strokeStyle = light ? "#ffffff" : "#071325";
      ctx.lineWidth = 4*u;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2*u;
      ctx.stroke();
    }
    function label(x,y,text,color) {
      const width = Math.min(W(),ctx.measureText(text).width + 22*u);
      x = Math.max(0,Math.min(W()-width,x-width/2));
      y = Math.max(0,Math.min(H()-34*u,y-17*u));
      ctx.beginPath(); ctx.roundRect(x,y,width,34*u,8*u);
      ctx.fillStyle=color; ctx.fill();
      ctx.strokeStyle="#071325"; ctx.lineWidth=u; ctx.stroke();
      ctx.fillStyle="#071325";
      ctx.fillText(text,x+11*u,y+17*u,Math.max(1,width-22*u));
    }
    for (const obj of objects) {
      if (!obj.visible) continue;
      const [a,b,c] = obj.points;
      if (obj.kind === "Risk") {
        const mid = (a.x+c.x)/2;
        for (const [p,color] of [[b,"#ff758b"],[c,"#4be2b6"]]) {
          ctx.fillStyle = color+"42";
          ctx.fillRect(a.x,a.y,c.x-a.x,p.y-a.y);
        }
        for (const [p,deep,pale] of [[b,"#a51b3d","#ff758b"],[c,"#00654f","#4be2b6"],[a,"#203854","#e1eaff"]]) {
          const light = lightAt(mid,p.y);
          ctx.beginPath(); ctx.moveTo(a.x,p.y); ctx.lineTo(c.x,p.y);
          stroke(light ? deep : pale,light);
        }
        label(c.x,b.y,"Stop","#ff98ac");
        label(c.x,c.y,"Target","#7ce8c8");
      } else if (obj.kind === "Note") {
        label(a.x,a.y,obj.text,"#ffdc8b");
      } else {
        const light = lightAt(a.x,a.y);
        const color = obj.kind === "Entry" ? "#a4d4ff" : "#85ebc8";
        const ink = light ? (obj.kind === "Entry" ? "#0753aa" : "#00654f") : color;
        const dir = a.y < 70*u ? 1 : a.y > H()-70*u ? -1 : obj.kind === "Entry" ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(a.x,a.y+45*u*dir); ctx.lineTo(a.x,a.y); stroke(ink,light);
        ctx.fillStyle=ink;ctx.beginPath();ctx.arc(a.x,a.y,6*u,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle=light ? "#fff" : "#071325";ctx.stroke();
        label(a.x,a.y+50*u*dir,obj.kind,color);
      }
    }
    if (preview) for (const p of points) {
      ctx.beginPath();ctx.arc(p.x,p.y,8*u,0,Math.PI*2);stroke("#fff",false);
    }
  }
  function paint() {
    if (!W()) return;
    const w=canvas.clientWidth,h=canvas.clientHeight,r=devicePixelRatio;
    canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
    scale=Math.min(w/W(),h/H())*zoom;
    const clamp = (v,size) => Math.max(-size,Math.min(size,v));
    dx=clamp(dx,Math.max(0,(W()*scale-w)/2));
    dy=clamp(dy,Math.max(0,(H()*scale-h)/2));
    ox=(w-W()*scale)/2+dx;oy=(h-H()*scale)/2+dy;
    const ctx=canvas.getContext("2d");
    ctx.setTransform(r*scale,0,0,r*scale,ox*r,oy*r);
    draw(ctx,true);
  }
  function tool(next) {
    mode=next; moving=null; points.length=0;form.hidden=true;
    if (mode !== "Pan") shown=true;
    for (const btn of nav.querySelectorAll("[data-tool]")) btn.setAttribute("aria-pressed",btn.dataset.tool===mode);
    canvas.style.cursor=mode==="Pan"?"grab":"crosshair";
    status(mode==="Pan"?"Zoom to pan. Export includes the whole tab and visible marks.":mode==="Risk"?"Click entry, then stop, then the opposite target at the right edge.":"Click to place "+mode.toLowerCase()+".");
    refresh();
  }
  function remember() {
    past.push(structuredClone(objects));
    if (past.length>40) past.shift();
  }
  function refresh() {
    $("[data-hide]").textContent=shown?"Hide":"Show";
    $("[data-undo]").disabled=!past.length;
    $("[data-list]").textContent="Objects · "+objects.length;
    const box=$("[data-items]");
    box.textContent=objects.length?"":"Choose a tool and click the snapshot.";
    objects.forEach((obj,i)=>{
      const row=document.createElement("div"), label=document.createElement("label");
      row.className="layer";
      const visible=document.createElement("input");
      visible.type="checkbox";visible.checked=obj.visible;
      visible.onchange=()=>{remember();obj.visible=visible.checked;shown=true;refresh()};
      label.append(visible,obj.text||obj.kind);
      const move=document.createElement("button");
      move.textContent="Move";
      move.onclick=()=>{
        $(".layers").hidden=true;
        tool("Move");
        moving=obj;
        status("Click a new position for " + (obj.kind==="Risk" ? "the entry corner." : obj.kind.toLowerCase()+"."));
      };
      const remove=document.createElement("button");
      remove.textContent="Remove";remove.onclick=()=>{remember();objects.splice(i,1);refresh()};
      row.append(label,move,remove);box.append(row);
    });
    paint();
  }
  function place(text) {
    remember();objects.push({kind:mode,points:points.slice(),text,visible:true});tool("Pan");
  }
  canvas.onpointerdown=e=>{
    if (!W() || !form.hidden || !e.isPrimary || e.button!==0) return;
    if (mode==="Pan") {
      drag={x:e.clientX-dx,y:e.clientY-dy};canvas.setPointerCapture(e.pointerId);return;
    }
    const x=(e.clientX-ox)/scale,y=(e.clientY-oy)/scale;
    if (x<0||y<0||x>W()||y>H()) return;
    if (moving) {
      const [anchor] = moving.points;
      const moved = moving.points.map(p=>({x:p.x+x-anchor.x, y:p.y+y-anchor.y}));
      if (moved.some(p=>p.x<0||p.x>W()||p.y<0||p.y>H())) {
        status("Keep the entire object inside the snapshot.");return;
      }
      remember();moving.points=moved;moving.visible=true;tool("Pan");return;
    }
    if (mode==="Risk") {
      const [a,b]=points;
      if (a && Math.abs(y-a.y)<3 || b && ((y-a.y)*(b.y-a.y)>=0 || x<a.x+12)) {
        status("Place stop and target on opposite sides of entry, with target to the right.");return;
      }
    }
    points.push({x,y});
    if (mode==="Note") {form.hidden=false;$("form input").value="";$("form input").focus();paint();return}
    if (mode==="Risk" && points.length<3) {
      status(points.length===1?"Click the stop level.":"Click the target level to the right of entry.");paint();return;
    }
    place();
  };
  canvas.onpointermove=e=>{if(drag){dx=e.clientX-drag.x;dy=e.clientY-drag.y;paint()}};
  canvas.onlostpointercapture=()=>drag=null;
  form.onsubmit=e=>{e.preventDefault();const text=$("form input").value.trim();if(text)place(text)};
  $("[data-cancel]").onclick=()=>tool("Pan");
  for (const btn of nav.querySelectorAll("[data-tool]")) btn.onclick=()=>{$(".layers").hidden=true;tool(btn.dataset.tool)};
  $("[data-list]").onclick=()=>{tool("Pan");$(".layers").hidden=!$(".layers").hidden};
  $("[data-done]").onclick=()=>$(".layers").hidden=true;
  $("[data-hide]").onclick=()=>{shown=!shown;tool("Pan")};
  $("[data-undo]").onclick=()=>{if(past.length){objects.splice(0,objects.length,...past.pop());tool("Pan")}};
  $("[data-fit]").onclick=()=>{zoom=1;dx=dy=0;paint()};
  $("[data-less]").onclick=()=>{zoom=Math.max(1,zoom/1.4);paint()};
  $("[data-more]").onclick=()=>{zoom=Math.min(6,zoom*1.4);paint()};
  const grip=$("[data-grip]");
  grip.onpointerdown=e=>{
    grip.setPointerCapture(e.pointerId);
    const x=e.clientX-nav.offsetLeft,y=e.clientY-nav.offsetTop;
    grip.onpointermove=e=>{
      nav.style.left=Math.max(0,Math.min(innerWidth-nav.offsetWidth,e.clientX-x))+"px";
      nav.style.top=Math.max(0,Math.min(innerHeight-nav.offsetHeight,e.clientY-y))+"px";
    };
  };
  grip.onlostpointercapture=()=>grip.onpointermove=null;
  const resize=()=>{nav.removeAttribute("style");paint()};
  function close(result) {
    window.removeEventListener("resize",resize);
    dialog.close(); dialog.remove();finish(result,{objects,shown,tone});
  }
  function output() {
    const out=document.createElement("canvas");out.width=W();out.height=H();draw(out.getContext("2d"),false);return out;
  }
  $("[data-save]").onclick=()=>output().toBlob(blob=>{
    if(!blob)return status("Could not create PNG.");
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download="Floe-chart.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  $("[data-apply]").onclick=()=>close(output().toDataURL("image/jpeg",.94));
  $("[data-close]").onclick=()=>close();
  dialog.oncancel=e=>{e.preventDefault();if(mode!=="Pan")tool("Pan");else close()};
  window.addEventListener("resize",resize);
  dialog.showModal();
  $("[data-apply]").disabled=$("[data-save]").disabled=true;
  image.onload=()=>{
    sample.canvas.width=Math.max(3,Math.ceil(W()/12));
    sample.canvas.height=Math.max(3,Math.ceil(H()/12));
    sample.drawImage(image,0,0,sample.canvas.width,sample.canvas.height);
    selectTone(tone);
    $("[data-apply]").disabled=$("[data-save]").disabled=false;tool("Pan")};
  image.onerror=()=>status("Cannot open this image. Cancel and capture again.");
  image.src=shot;
  return dialog;
};
