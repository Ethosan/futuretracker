import { defineConfig } from "vite";
import { extensionArchive } from "./scripts/extension.mjs";
import { rulePages } from "./scripts/rule-pages.mjs";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Files from public/ the service worker saves for offline use (screenshots are left out).
const PUBLIC_PRECACHE = ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon.svg", "apple-touch-icon.png", "manifest.webmanifest", "privacy.html", "terms.html", "support.html", "pages/pages.css", "pages/pages.js"];

// Builds dist/sw.js from ./sw.js: puts PRECACHE (every file of this build) and VERSION (a hash
// of those files, so any change installs a new worker) in front of it.
function serviceWorker() {
  return {
    name: "service-worker",
    apply: "build",
    closeBundle() {
      const assets = readdirSync("dist/assets").map((f) => "/assets/" + f).sort();
      const files = [...assets, ...PUBLIC_PRECACHE.map((f) => "/" + f)];
      const hash = createHash("sha256");
      for (const f of files) hash.update(f).update(readFileSync("dist" + f));
      const head = `const PRECACHE = ${JSON.stringify(["/app", "/classic.html", ...files])};\nconst VERSION = "${hash.digest("hex").slice(0, 12)}";\n`;
      writeFileSync("dist/sw.js", head + readFileSync("sw.js", "utf8"));
    },
  };
}

// Screenshot reading runs on the phone itself, with no upload. Its engine and English text data are
// copied from node_modules into /ocr/ at build time and only downloaded the first time you scan.
// They stay out of the offline cache so the app itself stays small.
const OCR_FILES = [
  ["ocr/worker.min.js", "node_modules/tesseract.js/dist/worker.min.js"],
  ["ocr/tesseract-core-lstm.wasm.js", "node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js"],
  ["ocr/tesseract-core-simd-lstm.wasm.js", "node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js"],
  ["ocr/tesseract-core-relaxedsimd-lstm.wasm.js", "node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["ocr/eng.traineddata.gz", "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"],
];
function ocrFiles() {
  return {
    name: "ocr-files",
    generateBundle() {
      for (const [fileName, from] of OCR_FILES) this.emitFile({ type: "asset", fileName, source: readFileSync(resolve(__dirname, from)) });
    },
    configureServer(server) {
      for (const [fileName, from] of OCR_FILES)
        server.middlewares.use("/" + fileName, (_req, res) => {
          res.setHeader("Content-Type", fileName.endsWith(".js") ? "text/javascript" : "application/octet-stream");
          res.end(readFileSync(resolve(__dirname, from)));
        });
    },
  };
}

const pkg = JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf-8"));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __FORCE_DEMO__: JSON.stringify(process.env.FT_PREVIEW_DEMO === "1") },
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, "app.html"), classic: resolve(__dirname, "classic.html"), landing: resolve(__dirname, "index.html"), notfound: resolve(__dirname, "404.html") },
    },
  },
  plugins: [serviceWorker(), ocrFiles(), {
    // The firm rule pages, built from the same presets as the app: /rules and /rules/<firm>.
    name: "rule-pages",
    generateBundle() {
      for (const { file, html } of rulePages()) this.emitFile({ type: "asset", fileName: file, source: html });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url.split("?")[0];
        const page = rulePages().find((p) => p.path === url || p.path === url + "/");
        if (!page) return next();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(page.html);
      });
    },
  }, {
    name: "journal-extension",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "floe-extension.zip", source: extensionArchive() });
    },
    configureServer(server) {
      server.middlewares.use("/floe-extension.zip", (_req, res) => {
        res.setHeader("Content-Type", "application/zip");
        res.end(extensionArchive());
      });
    },
  }],
});
