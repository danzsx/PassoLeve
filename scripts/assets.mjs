import { copyFileSync, cpSync, mkdirSync } from "node:fs";
mkdirSync("public/ocr", { recursive: true });
for (const name of [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
])
  copyFileSync("node_modules/tesseract.js-core/" + name, "public/ocr/" + name);
copyFileSync(
  "node_modules/tesseract.js/dist/worker.min.js",
  "public/ocr/worker.min.js",
);
copyFileSync(
  "node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz",
  "public/ocr/por.traineddata.gz",
);
cpSync("node_modules/pdfjs-dist/wasm", "public/pdf-wasm", { recursive: true });
