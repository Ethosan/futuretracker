// Trade screenshots, checked by their bytes before they're saved or uploaded: what the file
// really is (not what its name or the browser claims), and with the photo's hidden details
// removed. Phone photos carry GPS position, camera and time in EXIF/XMP; a screenshot sent to
// imgbb gets a public link, so those must not travel with it. Orientation is kept, so photos
// still show the right way up. Works on bytes only: no canvas, no re-encoding, no quality loss.

const u16be = (b, i) => (b[i] << 8) | b[i + 1];
const u32be = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u32le = (b, i) => ((b[i + 3] << 24) >>> 0) + (b[i + 2] << 16) + (b[i + 1] << 8) + b[i];
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

// "image/png", "image/jpeg", "image/webp", "image/gif" or null, from the file's first bytes.
export function sniffImageType(bytes) {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return "image/gif";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "image/webp";
  return null;
}

// The EXIF orientation (1-8) in a JPEG APP1 segment's payload, or 1.
export function exifOrientation(payload) {
  if (payload.length < 14 || ascii(payload, 0, 6) !== "Exif\0\0") return 1;
  const t = payload.subarray(6);
  const le = ascii(t, 0, 2) === "II";
  if (!le && ascii(t, 0, 2) !== "MM") return 1;
  const r16 = (i) => (i + 2 <= t.length ? (le ? t[i] | (t[i + 1] << 8) : u16be(t, i)) : 0);
  const r32 = (i) => (i + 4 <= t.length ? (le ? u32le(t, i) : u32be(t, i)) : 0);
  const ifd = r32(4);
  const count = r16(ifd);
  for (let k = 0; k < count; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > t.length) break;
    if (r16(e) === 0x0112) {
      const o = r16(e + 8);
      return o >= 1 && o <= 8 ? o : 1;
    }
  }
  return 1;
}

// An APP1 segment holding only the orientation tag.
function orientationSegment(o) {
  return Uint8Array.of(
    0xff, 0xe1, 0x00, 0x22, // APP1, length 34
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF, IFD0 at 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, o, 0x00, 0x00, // Orientation, SHORT, 1, o
    0x00, 0x00, 0x00, 0x00, // no next IFD
  );
}

const concat = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out;
};

// JPEG: drops APP1 (EXIF, XMP), APP13 (IPTC) and comments; keeps the image data, colour profile
// and orientation.
function stripJpeg(b) {
  const head = [b.subarray(0, 2)];
  const kept = [];
  let orientation = 1;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (b[i] === 0xff && i < b.length) i++; // fill bytes
    const marker = b[i];
    const start = i - 1;
    i++;
    if (marker === 0xda) { kept.push(b.subarray(start)); break; } // start of scan: the rest is image data
    if (marker === 0xd9) { kept.push(b.subarray(start, i)); break; }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { kept.push(b.subarray(start, i)); continue; }
    if (i + 2 > b.length) return null;
    const len = u16be(b, i);
    if (len < 2 || i + len > b.length) return null;
    const payload = b.subarray(i + 2, i + len);
    const segment = b.subarray(start, i + len);
    i += len;
    if (marker === 0xe1) { orientation = Math.max(orientation, exifOrientation(payload)); continue; }
    if (marker === 0xed || marker === 0xfe) continue;
    if (marker === 0xe0 && !kept.length) head.push(segment); // JFIF header stays first
    else kept.push(segment);
  }
  if (!kept.length) return null;
  if (orientation > 1) head.push(orientationSegment(orientation));
  return concat([...head, ...kept]);
}

// PNG: drops text chunks, EXIF and the modified time.
const PNG_DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);
function stripPng(b) {
  const parts = [b.subarray(0, 8)];
  let i = 8;
  while (i < b.length) {
    if (i + 12 > b.length) return null;
    const len = u32be(b, i);
    const end = i + 12 + len;
    if (end > b.length) return null;
    const type = ascii(b, i + 4, 4);
    if (!PNG_DROP.has(type)) parts.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  return concat(parts);
}

// WebP: drops the EXIF and XMP chunks and clears their flags in the extended header.
function stripWebp(b) {
  const parts = [];
  let i = 12;
  while (i < b.length) {
    if (i + 8 > b.length) return null;
    const type = ascii(b, i, 4);
    const len = u32le(b, i + 4);
    const end = i + 8 + len + (len & 1);
    if (i + 8 + len > b.length) return null;
    if (type === "VP8X") {
      const chunk = b.slice(i, Math.min(end, b.length));
      chunk[8] &= ~0x0c; // EXIF and XMP flags
      parts.push(chunk);
    } else if (type !== "EXIF" && type !== "XMP ") parts.push(b.subarray(i, Math.min(end, b.length)));
    i = end;
  }
  const body = concat(parts);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  const size = body.length + 4;
  head[4] = size & 255; head[5] = (size >> 8) & 255; head[6] = (size >> 16) & 255; head[7] = (size >>> 24) & 255;
  return concat([head, body]);
}

// { type, bytes } with metadata removed, or null if the bytes aren't a picture Floe takes.
// GIFs carry no EXIF and pass through unchanged.
export function cleanImage(bytes) {
  const type = sniffImageType(bytes);
  if (!type) return null;
  const clean = type === "image/jpeg" ? stripJpeg(bytes) : type === "image/png" ? stripPng(bytes) : type === "image/webp" ? stripWebp(bytes) : bytes;
  return clean ? { type, bytes: clean } : null;
}

// The browser version: a Blob in, a clean Blob out (typed by its bytes), or null.
export async function cleanImageBlob(blob) {
  const out = cleanImage(new Uint8Array(await blob.arrayBuffer()));
  return out && new Blob([out.bytes], { type: out.type });
}
