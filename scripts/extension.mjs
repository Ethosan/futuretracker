import { readFileSync } from "node:fs";
import { zipSync } from "fflate";

export function extensionArchive() {
  const names = [
    "manifest.json",
    "popup.html",
    "popup.js",
    "panel.js",
    "overlay.js",
    "disclosures.css",
    "frost.css",
    "csv.js",
    "symbols.js",
    "performance.js",
    "reports.js",
    "brokers.js",
    "folder.js",
    "review.html",
    "review.js",
    "draft.js",
    "icon16.png",
    "icon32.png",
    "icon48.png",
    "icon128.png",
    "explorer.js",
    "watch.js",
    "guide.js",
    "bridge.js",
  ];
  const files = Object.fromEntries(
    names.map((name) => [
      name,
      [
        readFileSync(new URL("../extension/" + name, import.meta.url)),
        { mtime: new Date(2020, 0, 1) },
      ],
    ]),
  );
  return zipSync(files);
}
