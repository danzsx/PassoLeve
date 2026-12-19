import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && d.name !== "sw.js")
  .map((d) => (d.parentPath + "/" + d.name).replaceAll("\\", "/").slice(4));
const hash = createHash("sha256");
files.forEach((n) => hash.update(readFileSync("dist" + n)));
const sw = readFileSync("scripts/sw.js", "utf8");
writeFileSync(
  "dist/sw.js",
  "const assets=" +
    JSON.stringify([...files, "/"]) +
    ',cacheName="passo-leve-' +
    hash.update(sw).digest("hex").slice(0, 12) +
    '";\n' +
    sw,
);
console.log("Offline:", files.length, "recursos locais");
