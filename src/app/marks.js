// Account and firm marks: a small rounded tile that tells firms and accounts apart at a glance.
// Order: the account's own logo, the account's own icon and colour, the firm's logo, the firm's icon and colour, the built-in default.
// Logos are pictures you add yourself, shrunk on the device and kept as "logo" records next to accounts, so they sync.
// When the site is built with a Brandfetch client ID, known firms without a logo or design of your own show their
// brand icon from Brandfetch's logo CDN, loaded straight into the page as Brandfetch asks (never stored or cached).
// If it fails to load, the built-in design underneath shows instead.
import { esc } from "./ui.js";

// Icons drawn on a 24 grid with a 2px stroke, white on the tile.
export const GLYPHS = {
  bolt: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
  gauge: '<path d="M4.5 17a8 8 0 1 1 15 0"/><path d="M12 13.5l4-4.5"/><circle cx="12" cy="14" r="1.3"/>',
  diamond: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.3 0-3.4 2.4-5.3 3.6-8.2.4 2 1.4 3.2 2.6 3.7C11.4 7 12.6 4.4 15 3c-.3 3 1.2 4.8 2.4 6.6.9 1.3 1.1 2.7 1.1 4.1 0 4.2-2.6 7.3-6.5 7.3z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  rocket: '<path d="M14.5 4.5c2.6-1 4.6-1 5-.6.4.4.4 2.4-.6 5L13 15.5l-4.5-4.5z"/><path d="M8.5 11 5 11.5 3.5 14l4 1M13 15.5 12.5 19l2.5 1.5 1-4"/><path d="M8 16c-1.6.4-2.6 1.6-3 4 2.4-.4 3.6-1.4 4-3"/>',
  mountain: '<path d="M2.5 19.5 9 8l3.5 6 2-3 7 8.5z"/><path d="M7.4 11 9 12.5 10.6 11"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
  shield: '<path d="M12 3 19.5 6v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  crown: '<path d="M3.5 8 8 12l4-7 4 7 4.5-4-1.8 10.5H5.3z"/><path d="M5.5 21h13"/>',
  wave: '<path d="M2.5 9c2.4 0 2.4-2.5 4.8-2.5S9.7 9 12 9s2.4-2.5 4.8-2.5S19.2 9 21.5 9M2.5 15c2.4 0 2.4-2.5 4.8-2.5S9.7 15 12 15s2.4-2.5 4.8-2.5 2.4 2.5 4.7 2.5"/>',
  chart: '<path d="M3.5 17.5 9 12l3.5 3.5 8-8"/><path d="M15 7.5h5.5V13"/>',
  leaf: '<path d="M5 19c0-8 5-13.5 15-14-.5 10-6 15-14 15"/><path d="M5 19 13 11"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2 0 2.8 5.8 1.5 5.8 4.4 0 1.2-1.2 2-2.9 2-1.3 0-2.5-.6-3-1.6M12 6v1.8M12 16.2V18"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="11.5" rx="2.5"/><path d="M16.5 13.8h.01"/>',
  flask: '<path d="M9.5 3.5h5M10.5 3.5V9l-5.2 8.6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 1.7-2.9L13.5 9V3.5"/><path d="M7.6 14.5h8.8"/>',
  firm: '<path d="M3.5 20.5h17M5 20.5V9.5L12 4l7 5.5v11"/><path d="M9 20.5v-6h6v6M9 11h.01M15 11h.01"/>',
};

// Colours that sit well on the Frost glass, all with white icons on top. No purple.
export const COLORS = {
  green: "#13a85b",
  blue: "#2563eb",
  sky: "#0284c7",
  teal: "#0e9f9a",
  amber: "#d98a06",
  coral: "#e4603b",
  rose: "#e11d48",
  slate: "#475569",
  ink: "#111827",
};

// Built-in looks for the firms in the plan library. These are our own icons, not the firms' logos.
export const FIRM_DEFAULTS = {
  tradeify: { glyph: "bolt", color: "green" },
  pace: { glyph: "gauge", color: "blue" },
  lucid: { glyph: "diamond", color: "teal" },
  topstep: { glyph: "star", color: "ink" },
  apex: { glyph: "mountain", color: "blue" },
  tpt: { glyph: "target", color: "green" },
  mffu: { glyph: "chart", color: "teal" },
  ftmo: { glyph: "shield", color: "ink" },
  the5ers: { glyph: "crown", color: "green" },
  fundednext: { glyph: "rocket", color: "sky" },
  fundingpips: { glyph: "wave", color: "blue" },
  breakout: { glyph: "flame", color: "ink" },
  personal: { glyph: "wallet", color: "slate" },
  paper: { glyph: "flask", color: "slate" },
};

// Ways to draw a tile: solid colour, dark with a coloured icon, soft tint, or a white tile with a coloured outline.
export const STYLES = ["solid", "dark", "soft", "line"];

// Ready-made designs per firm, to pick with one tap. [icon, colour, style]
const D = (list) => list.map(([glyph, color, style]) => ({ glyph, color, style }));
export const FIRM_DESIGNS = {
  tradeify: D([["bolt", "green", "solid"], ["bolt", "green", "dark"], ["bolt", "green", "soft"], ["chart", "green", "dark"], ["rocket", "green", "solid"], ["bolt", "ink", "line"]]),
  pace: D([["gauge", "blue", "solid"], ["gauge", "blue", "dark"], ["gauge", "sky", "soft"], ["wave", "blue", "solid"], ["rocket", "coral", "dark"], ["gauge", "ink", "line"]]),
  lucid: D([["diamond", "teal", "solid"], ["diamond", "teal", "dark"], ["diamond", "teal", "soft"], ["star", "teal", "solid"], ["leaf", "teal", "dark"], ["diamond", "ink", "line"]]),
  personal: D([["wallet", "slate", "solid"], ["wallet", "ink", "dark"], ["coin", "amber", "solid"], ["chart", "blue", "soft"], ["shield", "slate", "line"], ["crown", "amber", "dark"]]),
  paper: D([["flask", "slate", "solid"], ["flask", "sky", "soft"], ["target", "coral", "solid"], ["chart", "ink", "dark"], ["leaf", "green", "soft"], ["flask", "ink", "line"]]),
};

// Firm websites for Brandfetch, by firm key: preset firms by id, others by the name you typed ("n-" + name).
export const BRAND_DOMAINS = {
  topstep: "topstep.com", apex: "apextraderfunding.com", tpt: "takeprofittrader.com",
  mffu: "myfundedfutures.com", ftmo: "ftmo.com", the5ers: "the5ers.com",
  fundednext: "fundednext.com", "fundednext-futures": "helpfutures.fundednext.com", fundingpips: "fundingpips.com", breakout: "breakoutprop.com",
  "n-ftmo": "ftmo.com", "n-apex": "apextraderfunding.com", "n-apex-trader-funding": "apextraderfunding.com",
  "n-breakout": "breakoutprop.com", "n-breakout-prop": "breakoutprop.com",
  tradeify: "tradeify.co", "n-tradeify": "tradeify.co",
  pace: "pacefutures.com", "n-pace": "pacefutures.com", "n-pace-futures": "pacefutures.com",
  lucid: "lucidtrading.com", "n-lucid": "lucidtrading.com", "n-lucid-trading": "lucidtrading.com",
  "n-topstep": "topstep.com", "n-topstepx": "topstep.com",
  "n-fundednext": "fundednext.com", "n-funded-next": "fundednext.com", "n-fundednext-futures": "fundednext.com",
  "n-the5ers": "the5ers.com", "n-the-5ers": "the5ers.com", "n-5ers": "the5ers.com", "n-the-5-ers": "the5ers.com",
  "n-fundingpips": "fundingpips.com", "n-funding-pips": "fundingpips.com", "n-fundingpips-futures": "fundingpips.com",
  "n-my-funded-futures": "myfundedfutures.com", "n-myfundedfutures": "myfundedfutures.com", "n-mffu": "myfundedfutures.com",
  "n-vest-markets": "vestmarkets.com", "n-vestmarkets": "vestmarkets.com", "n-vest": "vestmarkets.com",
  "n-take-profit-trader": "takeprofittrader.com", "n-takeprofittrader": "takeprofittrader.com", "n-tpt": "takeprofittrader.com",
};

// Public client ID from Brandfetch's developer dashboard, set as VITE_BRANDFETCH_CLIENT_ID when the site is built.
const BRANDFETCH_ID = (typeof import.meta !== "undefined" && import.meta.env?.VITE_BRANDFETCH_CLIENT_ID) || "";

// The firm's square brand icon, twice the largest tile size; a 404 when Brandfetch has none, so the design shows.
export function brandLogo(key, id = BRANDFETCH_ID) {
  const d = BRAND_DOMAINS[key];
  if (!d || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) return "";
  return `https://cdn.brandfetch.io/domain/${d}/w/128/h/128/fallback/404/icon?c=${encodeURIComponent(id)}`;
}

// Trading platforms on the Connections page. NinjaTrader's icon is filed under its brokerage; Brandfetch has none for TradeSystem.
Object.assign(BRAND_DOMAINS, {
  "p-Tradovate": "tradovate.com", "p-TradingView": "tradingview.com",
  "p-NinjaTrader": "ninjatraderbrokerage.com", "p-ProjectX": "topstepx.com",
});

// A platform's badge: its letters, with the brand icon on top. If the icon can't load, dropBrokenBrand() leaves the letters.
export function platformBadge(source, letters, id = BRANDFETCH_ID) {
  const src = brandLogo("p-" + source, id);
  return src
    ? `<b class="has-web" aria-hidden="true">${esc(letters)}<img src="${esc(src)}" alt="" draggable="false" referrerpolicy="strict-origin-when-cross-origin" data-brand></b>`
    : `<b aria-hidden="true">${esc(letters)}</b>`;
}

// Tradeify publishes its green square icon at https://tradeify.co/ (apple-touch-icon).
const firmIcon = key => BRAND_DOMAINS[key] === "tradeify.co" ? "/tradeify.png" : brandLogo(key);

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// One key per firm, so every account of a firm shares its look. Preset firms by id, others by name.
export function firmKey(a) {
  if (!a) return "other";
  if (a.firm && a.firm !== "other") return a.firm;
  const name = String(a.firmName || "Other").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return "n-" + (name || "other");
}

export function firmDefault(key) {
  if (FIRM_DEFAULTS[key]) return FIRM_DEFAULTS[key];
  const names = Object.keys(COLORS).filter((c) => c !== "ink");
  return { glyph: "firm", color: names[hash(key) % names.length] };
}

export function firmDesigns(key) {
  if (FIRM_DESIGNS[key]) return FIRM_DESIGNS[key];
  const { color } = firmDefault(key);
  return D([["firm", color, "solid"], ["firm", color, "dark"], ["firm", color, "soft"], ["star", color, "solid"], ["target", color, "dark"], ["shield", color, "line"]]);
}

export const logoId = (scope, key) => `logo_${scope}_${key}`;

// logos: the "logo" records ({ id, kind:"logo", scope:"firm"|"acc", key, image?, glyph?, color? }).
export function markFor(a, logos = []) {
  const byId = new Map(logos.map((r) => [r.id, r]));
  const fk = firmKey(a);
  const own = a?.id ? byId.get(logoId("acc", a.id)) : null;
  const firm = byId.get(logoId("firm", fk));
  const base = firmDefault(fk);
  const pick = (k) => own?.[k] || a?.mark?.[k] || firm?.[k] || base[k];
  return {
    image: safeImage(own?.image) || (own?.glyph || own?.color || own?.style || a?.mark?.glyph || a?.mark?.color ? "" : safeImage(firm?.image)),
    glyph: GLYPHS[pick("glyph")] ? pick("glyph") : base.glyph,
    color: COLORS[pick("color")] ? pick("color") : base.color,
    style: STYLES.includes(pick("style")) ? pick("style") : "solid",
    custom: !!(own || a?.mark),
    // Only when nothing of yours is set for this account or its firm.
    web: own || a?.mark || firm ? "" : firmIcon(fk),
    firmKey: fk,
  };
}

export function firmMark(key, logos = []) {
  const r = logos.find((x) => x.id === logoId("firm", key));
  const base = firmDefault(key);
  return { image: safeImage(r?.image), web: r ? "" : firmIcon(key), glyph: GLYPHS[r?.glyph] ? r.glyph : base.glyph, color: COLORS[r?.color] ? r.color : base.color, style: STYLES.includes(r?.style) ? r.style : "solid", firmKey: key };
}

// The tile. size in px; label for screen readers when the mark stands alone.
export function markTile(m, size = 28, label = "") {
  const aria = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  const style = `--mk:${COLORS[m.color] || COLORS.slate};--ms:${size}px`;
  if (m.image) return `<span class="mark img" style="${style}" ${aria}><img src="${esc(m.image)}" alt="" draggable="false"></span>`;
  const look = STYLES.includes(m.style) && m.style !== "solid" ? " " + m.style : "";
  // The brand icon sits over the built-in design; if it can't load, dropBrokenBrand() removes it and the design shows.
  const web = m.web ? `<img class="mark-web" ${BRAND_DOMAINS[m.firmKey] === "fundingpips.com" ? 'data-fit="fundingpips" ' : ""}src="${esc(m.web)}" alt="" draggable="false" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" data-brand>` : "";
  return `<span class="mark${look}${web ? " has-web" : ""}" style="${style}" ${aria}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[m.glyph] || GLYPHS.firm}</svg>${web}</span>`;
}

// What the logo upload takes. Shown next to the upload so you know before you pick.
export const LOGO_TYPES = "image/png,image/jpeg,image/webp";
export const LOGO_MAX_MB = 5;
export const LOGO_HINT = `PNG, JPG or WebP, up to ${LOGO_MAX_MB} MB. Square works best, at least 128 × 128.`;

// Shrinks a picture to a square tile on the device (contain, centred), small enough to sync in one sheet cell.
export async function shrinkImage(file, px = 128) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Pick a PNG, JPG or WebP picture.");
  if (file.size > LOGO_MAX_MB * 1024 * 1024) throw new Error(`That picture is over ${LOGO_MAX_MB} MB. Pick a smaller one.`);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("That picture couldn't be read."));
      i.src = url;
    });
    for (const size of [px, 96, 72]) {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d");
      const s = Math.min(size / (img.width || size), size / (img.height || size));
      const w = img.width * s;
      const h = img.height * s;
      g.imageSmoothingQuality = "high";
      g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      for (const [type, q] of [["image/webp", 0.9], ["image/png"], ["image/webp", 0.75]]) {
        const out = c.toDataURL(type, q);
        if (out.startsWith("data:" + type) && out.length < 30000) return out;
      }
    }
    throw new Error("That picture is too detailed. Try a simpler logo.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Only pictures made by shrinkImage are shown, so nothing from a synced record can load from elsewhere.
export const safeImage = (s) => (typeof s === "string" && /^data:image\/(webp|png|jpeg);base64,[a-z0-9+/=]+$/i.test(s) ? s : "");

// One listener for the whole app: a brand icon that fails (offline, unknown firm) is taken off its tile.
export function dropBrokenBrand(doc = globalThis.document) {
  doc?.addEventListener(
    "error",
    (e) => {
      const t = e.target;
      if (t?.matches?.("img[data-brand]")) {
        t.parentElement?.classList.remove("has-web");
        t.remove();
      }
    },
    true,
  );
}
