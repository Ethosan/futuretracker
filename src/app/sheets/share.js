import { attachChart } from "./card-chart.js";
import { loops, motionThumb } from "../card-motion.js";
import { openSheet, esc } from "../ui.js";
import { BACKDROPS } from "../backdrop.js";
import { cardFacts, paintCard, scenes, landscape } from "../card.js";
import { blobOf, clip, imageFrom, library, photo, loadVideo, videoItem } from "../card-media.js";

export function openTradeCard(trade, demo) {
  const facts = cardFacts(trade, demo);
  const controller = new AbortController();
  const { signal } = controller;
  const urls = new Set();
  const urlFor = blob => {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  };
  const style = { name: "", shade: 18 };
  const saved = new Map();
  let frame, playing = false, previewPhase = 0;
  let selected = "loop0", tab = "Feed", output, revision = 0;
  const video = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream;
  const dialog = openSheet({
    title: "Share trade", cancelLabel: "Back",
    onClose() {
      stopPreview();
      controller.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
    },
    body: `<div class="studio">
      <div class="proof">
        <canvas width="1080" height="1080" role="img" aria-label="${esc(facts.symbol + " " + facts.pnl + ", " + facts.size + ", " + facts.result)}"></canvas>
        <video controls playsinline hidden></video>
        <button data-play class="link">Play background</button>
        <p class="form-note" data-chart-note>Import one-minute bars to show the actual trade.</p>
        <details data-bars hidden></details>
      </div>
      <div class="studio-tools">
        <fieldset>
          <div class="format-row">
            <select aria-label="Card shape" data-shape><option>Landscape</option><option>Rounded square</option></select>
            ${video ? `<select aria-label="Format" id="card-format"><option>6s video</option><option>4K PNG</option></select>` : "4K PNG"}
          </div>
          <div class="seg" aria-label="Background collections">${["Feed","Originals","Art","Floe","Yours"].map(t => `<button data-tab="${t}">${t}</button>`).join("")}</div>
          <div class="art-kinds" hidden></div>
          <div class="art-grid"></div>
          <label class="shade" hidden data-crop>Vertical crop <input type="range" min="0" max="100" value="50"></label>
          <div class="row art-actions" hidden><button class="link" data-upload>Upload photo or video</button><button class="link" data-remove>Remove selected</button></div>
          <input hidden type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime" data-file>
          <label class="shade">Dim background <input type="range" min="0" max="70" value="18"></label>
          <div class="identity">
            <button class="avatar" title="Upload avatar" aria-label="Upload avatar">+</button>
            <input hidden type="file" accept="image/png,image/jpeg,image/webp" data-avatar>
            <input class="text-input" aria-label="Display name" maxlength="26" placeholder="Your display name" autocomplete="off">
            <button class="link" data-clear hidden>Remove avatar</button>
          </div>
          <p class="form-note">Saved on this device. Uploaded clips play muted. Leave the name blank to hide your identity.</p>
          ${video ? `<div class="field"><label for="card-audio">Sound</label><select id="card-audio"><option>Silent</option><option>Surf</option><option>Rain</option></select></div>` : ""}
        </fieldset>
        <p class="form-note" role="status"></p>
        <div class="studio-actions"><button class="btn primary" data-export disabled>Save PNG</button><button class="btn" data-send hidden>Share</button></div>
      </div>
    </div>`,
  });
  dialog.classList.add("card-studio");
  const get = selector => dialog.querySelector(selector);
  const canvas = get("canvas"), player = get("video"), name = get(".text-input");
  const status = get("[role=status]"), save = get("[data-export]"), send = get("[data-send]");
  dialog.append(status, get(".studio-actions"));
  const movie = () => get("#card-format")?.value === "6s video";
  const active = new Map();
  const originals = {
    aurora: "Aurora", flare: "Solar flare", peak: "Summit", climb: "Whiteout",
    grass: "Rest", void: "Gravity", ridge: "Dusk", freefall: "Freefall",
    blossom: "Bloom", reflection: "Mirror", fist: "Victory", ink: "Ink",
  };
  for (const [id, name] of Object.entries(originals)) {
    const video = id === "aurora" || id === "flare";
    const path = "/card-originals/" + id;
    active.set(id, { name, video, original: path + (video ? ".mp4" : ".webp"), thumb: path + "-thumb.webp" });
  }
  const collections = {
    Anime: { ascent: "Ascent", meadow: "Day off", summit: "Wings" },
    Nature: Object.fromEntries(BACKDROPS.filter(b => b.tone).map(b => [b.id, b.name])),
    Films: { orbit: "Beyond", floor: "Wall Street" },
    Cars: { apex: "Apex" },
    "Fine art": { touch: "Creation", icarus: "Icarus" },
  };
  let kind = "Anime";
  for (const [group, works] of Object.entries(collections)) {
    if (group === "Nature") continue;
    for (const [id, name] of Object.entries(works)) {
      active.set(id, { name, art: true, thumb: "/card-art/" + id + "-thumb.webp" });
    }
  }
  const kinds = get(".art-kinds");
  kinds.innerHTML = Object.keys(collections).map(k => `<button data-kind="${k}">${k}</button>`).join("");
  loops.forEach((name, motion) => active.set("loop" + motion, { name, motion, thumb: motionThumb(motion) }));
  scenes.forEach(([name], i) => active.set("feed" + i, { name, thumb: landscape(i, 180).toDataURL(), i }));
  BACKDROPS.filter(b => b.tone).forEach(b => active.set(b.id, { name: b.name, thumb: "/backdrops/" + b.id + "-thumb.webp" }));

  function gallery() {
    for (const b of dialog.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === tab);
    kinds.hidden = tab !== "Art";
    for (const b of kinds.children) b.setAttribute("aria-pressed", b.dataset.kind === kind);
    const items = tab === "Originals" ? Object.keys(originals).map(id => [id,active.get(id)]) : tab === "Yours" ? [...saved] : tab === "Art" ?
      Object.keys(collections[kind]).map(id => [id, active.get(id)]) :
      [...active].filter(([, b]) => !b.art && !b.original && (b.i != null || b.motion != null) === (tab === "Feed"));
    get(".art-grid").classList.toggle("originals",tab === "Originals");
    get(".art-grid").classList.toggle("paintings", tab === "Art" || tab === "Originals");
    get(".art-grid").innerHTML = items.map(([id, art]) =>
      `<button data-art="${esc(id)}" aria-pressed="${id === selected}"><img alt="" src="${esc(art.thumb)}">${art.motion != null || art.video ? "▶ " : ""}${esc(art.name)}</button>`).join("") || '<p class="form-note">Choose a photo or video up to 100 MB.</p>';
    get(".art-actions").hidden = tab !== "Yours";
    get("[data-remove]").hidden = !saved.has(selected);
  }

  function stopPreview() {
    playing = false;
    cancelAnimationFrame(frame);
    style.background?.pause?.();
    get("[data-play]").textContent = "Play background";
  }
  get("[data-play]").onclick = async () => {
    if (playing) return stopPreview();
    const start = performance.now();
    playing = true;
    get("[data-play]").textContent = "Pause background";
    try { await style.background?.play?.(); }
    catch { stopPreview(); status.textContent = "This video can’t play here."; return; }
    function draw() {
      if (!playing) return;
      previewPhase = (performance.now() - start) / 6000;
      paintCard(canvas, facts, style, previewPhase);
      frame = requestAnimationFrame(draw);
    }
    draw();
  };

  function preview() {
    style.wide = get("[data-shape]").value === "Landscape";
    dialog.classList.toggle("rounded-card", !style.wide);
    const width = style.wide ? 1920 : 1080;
    const bg = style.background;
    get("[data-crop]").hidden = !bg || !(bg.videoHeight || bg.height) ||
      (bg.videoWidth || bg.width) / (bg.videoHeight || bg.height) >= width / 1080;
    style.position = Number(get("[data-crop] input").value) / 100;
    if (canvas.width !== width) canvas.width = width;
    get("[data-play]").hidden = !style.background;
    revision++;
    if (output) {
      URL.revokeObjectURL(output.url);
      urls.delete(output.url);
      output = null;
    }
    player.pause();
    player.removeAttribute("src");
    player.hidden = true;
    canvas.hidden = false;
    send.hidden = true;
    save.textContent = movie() ? "Create video" : "Save PNG";
    save.disabled = !style.logo || !style.background;
    get("[data-clear]").hidden = !style.avatar;
    get(".avatar").style.backgroundImage = style.avatar ? "url(" + style.avatar.src + ")" : "";
    get(".avatar").textContent = style.avatar ? "" : "+";
    style.name = name.value.trim();
    style.shade = Number(get(".shade:not([data-crop]) input").value);
    status.textContent = "";
    paintCard(canvas, facts, style, previewPhase);
  }

  async function select(id) {
    const art = saved.get(id) || active.get(id);
    stopPreview();
    previewPhase = 0;
    let image;
    if (art.motion != null) image = true;
    else if (art.i != null) image = landscape(art.i, 3840);
    else if (art.video) {
      // Fetch a complete file so cached playback does not rely on range requests.
      const blob = art.blob || await fetch(art.original).then(r => {
        if (!r.ok) throw Error("Video unavailable");
        return r.blob();
      });
      image = await loadVideo(urlFor(blob));
    } else {
      const src = art.original || (art.art ? "/card-art/" : "/backdrops/") + id + ".webp";
      image = await imageFrom(art.blob ? urlFor(art.blob) : src);
    }
    style.art = art.art;
    get("[data-crop] input").value = 50;
    if (video && !get("#card-format").dataset.chosen) {
      get("#card-format").value = tab === "Art" || ((art.original || art.blob) && !art.video) ? "4K PNG" : "6s video";
      get("#card-audio").parentElement.hidden = !movie();
    }
    style.motion = art.motion;
    selected = id;
    style.background = image;
    gallery();
    preview();
  }

  async function busy(task, error = "Couldn’t load this image. Try a different file or free up device storage.") {
    get("[data-bars]").inert = get("[data-play]").disabled = true;
    get("fieldset").disabled = save.disabled = true;
    try { await task(); }
    catch { status.textContent = error; }
    finally {
      get("[data-bars]").inert = get("[data-play]").disabled = false;
      get("fieldset").disabled = false;
      save.disabled = !style.background || !style.logo;
    }
  }

  dialog.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; gallery(); }
    if (b.dataset.kind) { kind = b.dataset.kind; gallery(); }
    if (b.dataset.art) busy(() => select(b.dataset.art));
    if (b.matches("[data-upload]")) get("[data-file]").click();
    if (b.matches(".avatar")) get("[data-avatar]").click();
    if (b.matches("[data-clear]")) busy(async () => {
      await library("remove", "avatar");
      style.avatar = null;
      preview();
    });
    if (b.matches("[data-remove]") && saved.has(selected) && confirm("Remove this saved background from this device?")) busy(async () => {
      await library("remove", selected);
      saved.delete(selected);
      await select("night");
    });
  });

  for (const input of dialog.querySelectorAll("[data-file], [data-avatar]")) input.onchange = () => busy(async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const avatar = input.hasAttribute("data-avatar");
    const key = avatar ? "avatar" : "photo-" + Date.now();
    if (file.size > 100 * 1024 * 1024) throw Error("File too large");
    const item = !avatar && file.type.startsWith("video/") ? await videoItem(file, urlFor(file)) : await photo(file, avatar ? 384 : 3840);
    await library("save", key, item);
    if (avatar) {
      style.avatar = await imageFrom(item.thumb);
      preview();
    } else {
      saved.set(key, { ...item, name: (item.video ? "Clip " : "Photo ") + (saved.size + 1) });
      await select(key);
    }
  });
  name.oninput = () => {
    preview();
    try { localStorage.setItem("floe-card-name", name.value); }
    catch { status.textContent = "Your name is available for this card only."; }
  };
  for (const range of dialog.querySelectorAll("[type=range]")) range.oninput = preview;
  get("[data-shape]").onchange = preview;
  if (video) {
    get("#card-format").onchange = () => {
      get("#card-format").dataset.chosen = "yes";
      get("#card-audio").parentElement.hidden = !movie();

      preview();
    };
    get("#card-audio").onchange = preview;
  }

  function download() {
    const link = document.createElement("a");
    link.href = output.url;
    link.download = output.file.name;
    link.click();
  }
  save.onclick = () => busy(async () => {
    if (output) return download();
    stopPreview();
    const version = revision;
    status.textContent = movie() ? "Recording 6 seconds… Keep this tab open." : "Rendering image…";
    let blob;
    if (movie()) blob = await clip(facts, style, get("#card-audio").value, signal);
    else {
      const full = document.createElement("canvas");
      full.width = 3840;
      full.height = style.wide ? 2160 : 3840;
      paintCard(full, facts, style, previewPhase);
      blob = await blobOf(full);
      full.width = 0;
    }
    if (signal.aborted || revision !== version) return;
    const ext = blob.type.split("/")[1];
    const file = new File([blob], "Floe-trade." + ext, { type: blob.type });
    output = { file, url: urlFor(file) };
    send.hidden = !navigator.canShare?.({ files: [file] });
    status.textContent = movie() ? "Preview your clip before sharing." : style.wide ? "3840 × 2160 PNG ready" : "3840 × 3840 PNG ready";
    if (movie()) {
      get("[data-play]").hidden = true;
      canvas.hidden = true;
      player.src = output.url;
      player.hidden = false;
      save.textContent = "Save video";
    } else download();
  }, "Export failed. Try a smaller photo or switch to PNG.");
  send.onclick = async () => {
    try { await navigator.share({ files: [output.file], title: "Floe" }); }
    catch (err) { if (err.name !== "AbortError") status.textContent = "Save the file and share it from your device."; }
  };

  gallery();
  busy(async () => {
    style.logo = await imageFrom("/icon-192.png");
    try {
      name.value = localStorage.getItem("floe-card-name") || "";
      for (const item of await library("list")) {
        if (item.key.startsWith("bars:")) continue;
        if (item.key === "avatar") style.avatar = await imageFrom(urlFor(item.blob));
        else saved.set(item.key, { ...item, name: (item.video ? "Clip " : "Photo ") + (saved.size + 1) });
      }
    } catch { /* Built-in art works without storage. */ }
    await select("loop0");
    attachChart(dialog, trade, facts, preview);
  });
}
