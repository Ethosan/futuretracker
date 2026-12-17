import { readFileSync } from "node:fs";
import { zipSync } from "fflate";

export function extensionArchive() {
  const names = [
    "manifest.json",
    "popup.html",
    "popup.js",
    "watch.js",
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
