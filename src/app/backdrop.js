// A picture behind the whole app, with the panels turned to glass over it.
// Four scenes ship with the app (painted for FutureTracker at 4K by scripts/draw-backdrops.py, a tall one for
// phones and a wide one for computers), or you can use a photo of your own.
// Your photo is shrunk on the phone and kept on this device only.

export const BACKDROPS = [
  { id: "", name: "None" },
  { id: "glacier", name: "Glacier", tone: "light" },
  { id: "dawn", name: "Dawn", tone: "light" },
  { id: "sea", name: "Open sea", tone: "light" },
  { id: "night", name: "Night ice", tone: "dark" },
  { id: "photo", name: "Your photo" },
];

const KEY = "tj2_backdrop";
const PHOTO = "tj2_backdrop_photo";
const TONE = "tj2_backdrop_tone";
const read = (k) => {
  try {
    return localStorage.getItem(k) || "";
  } catch {
    return "";
  }
};
const write = (k, v) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
};

export const getBackdrop = () => {
  const id = read(KEY);
  if (id === "photo" && !read(PHOTO)) return "";
  return BACKDROPS.some((b) => b.id === id) ? id : "";
};
export const hasPhoto = () => !!read(PHOTO);

let layer = null;
export function paintBackdrop() {
  if (typeof document === "undefined") return;
  // ?bg=glacier opens the app with that background and keeps it, like ?look= does for looks.
  const asked = new URLSearchParams(location.search).get("bg");
  if (asked != null && BACKDROPS.some((b) => b.id === asked && b.id !== "photo")) write(KEY, asked);
  const id = getBackdrop();
  const root = document.documentElement;
  if (!id) {
    delete root.dataset.bg;
    delete root.dataset.bgTone;
    layer?.remove();
    layer = null;
    return;
  }
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "photo-bg";
    layer.setAttribute("aria-hidden", "true");
    document.body.prepend(layer);
  }
  const u = (s) => `url("${s.replace(/"/g, "%22")}")`;
  const tall = id === "photo" ? read(PHOTO) : `/backdrops/${id}.webp`;
  const wide = id === "photo" ? tall : `/backdrops/${id}-wide.webp`;
  layer.style.setProperty("--bg-tall", u(tall));
  layer.style.setProperty("--bg-wide", u(wide));
  layer.style.backgroundImage = "";
  root.dataset.bg = id;
  root.dataset.bgTone = id === "photo" ? read(TONE) || "light" : BACKDROPS.find((b) => b.id === id).tone;
}

export function setBackdrop(id) {
  write(KEY, id);
  paintBackdrop();
}

// Shrinks the photo to fit 2560px (sharp on any phone) and keeps it as a JPEG, and notes whether it is mostly dark
// so the glass and the text over it can be set to stay readable.
export async function usePhoto(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const s = document.createElement("canvas");
  s.width = s.height = 24;
  s.getContext("2d").drawImage(c, 0, 0, 24, 24);
  const px = s.getContext("2d").getImageData(0, 0, 24, 24).data;
  let lum = 0;
  for (let i = 0; i < px.length; i += 4) lum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
  lum /= px.length / 4;
  // High quality first; only if it is too big for the phone's storage, step down gently.
  let q = 0.92;
  let url = c.toDataURL("image/jpeg", q);
  while (url.length > 2400000 && q > 0.6) url = c.toDataURL("image/jpeg", (q -= 0.08));
  if (!write(PHOTO, url)) throw new Error("full");
  write(TONE, lum < 110 ? "dark" : "light");
  setBackdrop("photo");
}

export function removePhoto() {
  write(PHOTO, "");
  write(TONE, "");
  if (read(KEY) === "photo") setBackdrop("");
}

// The picker in Settings: a strip of the scenes, then a tile to add or change your photo.
export function backdropPicker() {
  const cur = getBackdrop();
  return `<div class="group-label">Background</div>
  <div class="look-strip bg-strip" role="group" aria-label="Background">${BACKDROPS.filter((b) => b.id !== "photo").map((b) => `<button type="button" class="bg-card" data-pick-bg="${b.id}" aria-pressed="${cur === b.id}"><span class="bg-thumb ${b.id ? "" : "none"}"${b.id ? ` style="background-image:url('/backdrops/${b.id}-thumb.webp')"` : ""}></span><span class="look-name">${b.name}</span></button>`).join("")}${hasPhoto() ? `<button type="button" class="bg-card" data-pick-bg="photo" aria-pressed="${cur === "photo"}"><span class="bg-thumb photo" style="background-image:url('${read(PHOTO)}')"></span><span class="look-name">Your photo</span></button>` : `<label class="bg-card"><input type="file" accept="image/*" data-bg-photo hidden><span class="bg-thumb photo">+</span><span class="look-name">Add photo</span></label>`}</div>
  ${hasPhoto() ? `<div class="list"><label class="item"><input type="file" accept="image/*" data-bg-photo hidden><div class="grow"><div class="title">Change your photo</div></div></label><button type="button" class="item" data-bg-remove><div class="grow"><div class="title neg">Remove your photo</div></div></button></div>` : ""}`;
}
