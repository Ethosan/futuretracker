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

// Timestamp every frame explicitly. A slow encoder must never shorten a clip.
async function encodeFrames(canvas, facts, style, sound, signal, progress) {
  const { Muxer, ArrayBufferTarget } = await import("webm-muxer");
  const { width, height } = canvas;
  const fps = 24, frames = fps * 6, sampleRate = 48000;
  const withAudio = sound !== "Silent";
  const mux = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "V_VP8", width, height, frameRate: fps },
    audio: withAudio ? { codec: "A_OPUS", sampleRate, numberOfChannels: 1 } : undefined,
    firstTimestampBehavior: "offset",
  });
  let error, audio;
  const fail = err => { error = err; };
  const encoder = new VideoEncoder({ output: (chunk, meta) => mux.addVideoChunk(chunk,meta), error:fail });
  const video = style.background instanceof HTMLVideoElement ? style.background : null;
  const start = video?.currentTime;
  try {
    encoder.configure({ codec:"vp8", width, height, framerate:fps, bitrate:8000000, latencyMode:"realtime" });
    if (withAudio) {
      audio = new AudioEncoder({ output:(chunk, meta) => mux.addAudioChunk(chunk,meta), error:fail });
      audio.configure({ codec:"opus", sampleRate, numberOfChannels:1, bitrate:64000 });
      let previous = 0;
      const mix = sound === "Rain" ? .45 : .08;
      for (let i = 0; i < 300; i++) {
        const data = new Float32Array(960);
        for (let j = 0; j < data.length; j++) {
          const t = (i + j / data.length) / 300;
          previous += mix * (Math.random() - .5 - previous);
          data[j] = previous * Math.sin(Math.PI*t) * (.3 + .15*Math.sin(4*Math.PI*t));
        }
        const packet = new AudioData({format:"f32",sampleRate,numberOfChannels:1,numberOfFrames:960,timestamp:i*20000,data});
        audio.encode(packet);
        packet.close();
      }
      await audio.flush();
    }
    for (let i=0; i<frames; i++) {
      signal.throwIfAborted();
      if (error) throw error;
      if (video) {
        const time = ((style.poster || 0) + i/fps) % video.duration;
        if (Math.abs(video.currentTime - time) > .001) {
          await new Promise((resolve,reject) => {
            const timeout = setTimeout(() => finish(Error("Seek timed out")), 10000);
            const cancel = () => finish(signal.reason);
            function finish(err) {
              clearTimeout(timeout);
              signal.removeEventListener("abort",cancel);
              if (err) reject(err); else resolve();
            }
            signal.addEventListener("abort",cancel,{once:true});
            video.onseeked = () => finish();
            video.onerror = () => finish(Error("Cannot decode video"));
            video.currentTime = time;
          });
        }
      }
      paintCard(canvas,facts,style,i/frames);
      const frame = new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
      try { encoder.encode(frame,{keyFrame:i%fps === 0}); } finally { frame.close(); }
      if (i%6 === 5) {
        progress?.(Math.round((i+1)*100/frames));
        await encoder.flush();
        await new Promise(resolve => setTimeout(resolve,0));
      }
    }
    await encoder.flush();
    if (error) throw error;
    mux.finalize();
    // webm-muxer writes the final frame start as Duration. Include its display interval.
    const header = new DataView(mux.target.buffer);
    for (let i = 0; i + 11 <= Math.min(header.byteLength, 1024); i++) {
      if (header.getUint16(i) === 0x4489 && header.getUint8(i+2) === 0x88 && header.getFloat64(i+3) === 5958) {
        header.setFloat64(i+3, 6000);
        break;
      }
    }
    return new Blob([mux.target.buffer],{type:"video/webm"});
  } finally {
    if (encoder.state !== "closed") encoder.close();
    if (audio && audio.state !== "closed") audio.close();
    if (video) {
      video.onseeked = video.onerror = null;
      video.currentTime = start;
    }
  }
}

export async function clip(facts, style, sound, signal, progress) {
  const canvas = document.createElement("canvas");
  canvas.width = style.wide ? 1920 : 1080;
  canvas.height = 1080;
  const frameStyle = { ...style, recording: true };
  if (window.VideoEncoder && (sound === "Silent" || window.AudioEncoder) &&
      (await VideoEncoder.isConfigSupported({ codec:"vp8",width:canvas.width,height:1080 })).supported) {
    return encodeFrames(canvas, facts, frameStyle, sound, signal, progress);
  }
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
      style.background.currentTime = style.poster || 0;
      if (style.background.seeking) await new Promise(resolve => style.background.addEventListener("seeked", resolve, { once:true }));
      await style.background.play();
    }
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 8000000 });
    const chunks = [];
    return await new Promise((resolve, reject) => {
      let frame, timer;
      const stop = () => {
        clearTimeout(timer);
        clearInterval(frame);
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
      }
      draw();
      frame = setInterval(draw, 1000 / 30);
      timer = setTimeout(stop, 6000);
    });
  } finally {
    style.background?.pause?.();
    stream.getTracks().forEach(track => track.stop());
    ctx?.close();
  }
}
