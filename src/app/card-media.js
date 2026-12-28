import { paintCard } from "./card.js";

// Saved photos are local blobs. Never package them with synced journal records.
export async function library(action, key, value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("floe-card-art", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("art");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("art", ["list","get"].includes(action) ? "readonly" : "readwrite");
      const store = tx.objectStore("art");
      const request = action === "get" ? store.get(key) : action === "list" ? store.getAll() :
        action === "remove" ? store.delete(key) : store.put({ key, ...value }, key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function loadVideo(url) {
  const video = document.createElement("video");
  video.muted = video.loop = video.playsInline = true;
  return new Promise((resolve, reject) => {
    // Wait for an actual decoded frame before drawing the paused poster.
    video.preload = "auto";
    video.onloadeddata = () => {
      video.onloadeddata = null;
      video.onseeked = () => resolve(video);
      video.currentTime = Math.min(.1, video.duration / 2);
    };
    video.onerror = () => reject(Error("Unsupported video"));
    video.src = url;
  });
}

export async function videoItem(blob, url) {
  const v = await loadVideo(url);
  const canvas = document.createElement("canvas");
  canvas.width = 180;
  canvas.height = 135;
  canvas.getContext("2d").drawImage(v,0,0,180,135);
  return { blob, video: true, thumb: canvas.toDataURL() };
}

export function imageFrom(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

export const blobOf = (canvas, type = "image/png") => new Promise((resolve, reject) =>
  canvas.toBlob(b => b ? resolve(b) : reject(new Error("Image export failed")), type, .95));

export async function photo(file, size) {
  const url = URL.createObjectURL(file);
  try {
    const image = await imageFrom(url);
    const canvas = document.createElement("canvas");
    const edge = Math.min(image.width, image.height);
    const ratio = Math.min(1, size / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const c = canvas.getContext("2d");
    c.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await blobOf(canvas, file.type === "image/png" ? "image/png" : "image/jpeg");
    canvas.width = canvas.height = size === 384 ? 320 : 128;
    c.drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge, 0, 0, canvas.width, canvas.height);
    return { blob, thumb: canvas.toDataURL() };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Filtered noise for non-musical ambience. Only the exported clip receives sound.
function ambience(ctx, sound) {
  const output = ctx.createMediaStreamDestination();
  const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / data.length;
    const envelope = Math.sin(Math.PI * t) * (.65 + .35 * Math.sin(4 * Math.PI * t));
    data[i] = (Math.random() - .5) * envelope * .45;
  }
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.frequency.value = sound === "Surf" ? 650 : 4100;
  source.connect(filter).connect(output);
  return { output, source };
}

export async function clip(facts, style, sound, signal) {
  const canvas = document.createElement("canvas");
  canvas.width = style.wide ? 1920 : 1080;
  canvas.height = 1080;
  const frameStyle = { ...style, recording: true };
  const stream = canvas.captureStream(30);
  let ctx;
  try {
    let audio;
    if (sound !== "Silent") {
      ctx = new AudioContext();
      await ctx.resume();
      audio = ambience(ctx, sound);
      stream.addTrack(audio.output.stream.getAudioTracks()[0]);
    }
    if (style.background instanceof HTMLVideoElement) {
      style.background.currentTime = 0;
      await style.background.play();
    }
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 8000000 });
    const chunks = [];
    return await new Promise((resolve, reject) => {
      let frame, timer;
      const stop = () => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onerror = e => { stop(); reject(e.error); };
      recorder.onstop = () => {
        stop();
        const blob = new Blob(chunks, { type: recorder.mimeType.split(";")[0] });
        if (signal.aborted || !blob.size) reject(new Error("Recording interrupted"));
        else resolve(blob);
      };
      signal.throwIfAborted();
      recorder.start();
      signal.addEventListener("abort", stop, { once: true });
      audio?.source.start();
      const start = performance.now();
      function draw() {
        try { paintCard(canvas, facts, frameStyle, (performance.now() - start) / 6000); }
        catch (err) { stop(); reject(err); return; }
        frame = requestAnimationFrame(draw);
      }
      draw();
      timer = setTimeout(stop, 6000);
    });
  } finally {
    style.background?.pause?.();
    stream.getTracks().forEach(track => track.stop());
    ctx?.close();
  }
}
