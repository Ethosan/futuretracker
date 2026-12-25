// Turns a screenshot into text on the device, then into a trade. Nothing leaves the phone.
// The OCR engine (about 7 MB) loads the first time and is kept by the browser after that.
import { parseTradeText } from "./scan.js";

let workerPromise = null;
async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/",
        langPath: "/ocr/",
        workerBlobURL: false,
        logger: (m) => onProgress?.(m),
      });
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

// Picture files are scaled so the longest side is about 2000px: big enough to read, small enough to be quick.
async function prepare(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    if (k === 1) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, "image/png"));
  } catch {
    return file;
  }
}

export async function readTradeFromImage(file, onProgress) {
  const worker = await getWorker(onProgress);
  const { data } = await worker.recognize(await prepare(file));
  return { ...parseTradeText(data.text), text: data.text };
}
