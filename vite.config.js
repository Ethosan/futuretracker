import { defineConfig } from "vite";
import { extensionArchive } from "./scripts/extension.mjs";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Files from public/ the service worker saves for offline use (screenshots are left out).
const PUBLIC_PRECACHE = ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon.svg", "icon-glass.svg", "manifest.webmanifest", "privacy.html", "terms.html"];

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
      const head = `const PRECACHE = ${JSON.stringify(["/", "/classic.html", ...files])};\nconst VERSION = "${hash.digest("hex").slice(0, 12)}";\n`;
      writeFileSync("dist/sw.js", head + readFileSync("sw.js", "utf8"));
    },
  };
}

const pkg = JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf-8"));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __FORCE_DEMO__: JSON.stringify(process.env.FT_PREVIEW_DEMO === "1") },
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, "index.html"), classic: resolve(__dirname, "classic.html"), landing: resolve(__dirname, "landing.html") },
    },
  },
  plugins: [serviceWorker(), {
    name: "journal-extension",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "futuretracker-extension.zip", source: extensionArchive() });
    },
    configureServer(server) {
      server.middlewares.use("/futuretracker-extension.zip", (_req, res) => {
        res.setHeader("Content-Type", "application/zip");
        res.end(extensionArchive());
      });
    },
  }],
});
