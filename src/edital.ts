export function outline(raw: string) {
  let input = raw
    .normalize("NFC")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
  const lines: string[] = [];
  // Evita dividir endereços como 802.11 e mantém a numeração oficial.
  input = input.replace(
    /([:;.])\s+(?=\d{1,2}(?:\.\d{1,2})*\.?\s+[A-ZÁÉÍÓÚÂÊÔÃÇ])/g,
    "$1\n",
  );
  for (let s of input.split("\n")) {
    s = s.trim();
    if (!s || /^\d+$/.test(s)) continue;
    if (/^#/.test(s)) {
      lines.push(s);
      continue;
    }
    const parts = s.match(/^([A-ZÀ-Ü][A-ZÀ-Ü /,()–—-]{2,100}):\s*(.*)$/u);
    if (parts) {
      lines.push("# " + parts[1].trim());
      s = parts[2];
    }
    if (!s) continue;
    if (
      s === s.toUpperCase() &&
      /[A-ZÀ-Ü]{3}/u.test(s) &&
      s.length < 95 &&
      !/^\d/.test(s)
    ) {
      lines.push("# " + s);
      continue;
    }
    if (
      lines.length &&
      !lines.at(-1)?.startsWith("#") &&
      /^[a-zà-ü]/.test(s) &&
      !/[.;]$/.test(lines.at(-1)!)
    )
      lines[lines.length - 1] += " " + s;
    else lines.push(s);
  }
  if (!lines[0]?.startsWith("#") && lines.length)
    lines.unshift("# Conteúdo programático");
  return lines.join("\n");
}
export type Section = {
  name: string;
  topics: { name: string; group: string }[];
};
export function sections(input: string) {
  const result: Section[] = [];
  let group = "";
  for (const line of input
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean)) {
    if (line.startsWith("##")) {
      group = line.slice(2).trim();
      continue;
    }
    if (line.startsWith("#")) {
      const name = line.slice(1).trim();
      if (name) result.push({ name, topics: [] });
      group = "";
      continue;
    }
    if (!result.length)
      result.push({ name: "Conteúdo programático", topics: [] });
    result.at(-1)!.topics.push({ name: line.replace(/^[-•] /, ""), group });
  }
  return result;
}
export function pagesToRead(pages: string, count: number) {
  const set = new Set<number>();
  for (const part of (pages.trim() || "1-" + count).split(",")) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) throw Error("Use páginas como 12-16, 20.");
    const a = Number(m[1]),
      b = Number(m[2] || m[1]);
    if (a < 1 || a > b || b > count)
      throw Error("O PDF tem " + count + " páginas. Confira o intervalo.");
    for (let i = a; i <= b; i++) set.add(i);
  }
  return [...set];
}
export async function pdfText(
  file: File,
  pages: string,
  update: (msg: string) => void,
  ocr: boolean,
) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
    wasmUrl: location.origin + "/pdf-wasm/",
  });
  let worker: import("tesseract.js").Worker | undefined;
  const all: { page: number; text: string }[] = [];
  try {
    const doc = await task.promise;
    for (const i of pagesToRead(pages, doc.numPages)) {
      update("Lendo página " + i + " de " + doc.numPages + "…");
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let text = "",
        y = 0;
      for (const part of content.items)
        if ("str" in part) {
          if (y && Math.abs(y - part.transform[5]) > 4 && !text.endsWith("\n"))
            text += "\n";
          y = part.transform[5];
          text += part.str + (part.hasEOL ? "\n" : " ");
        }
      if (ocr && text.trim().length < 40) {
        update("Reconhecendo texto da página " + i + "…");
        if (!worker) {
          const tess = await import("tesseract.js");
          worker = await tess.createWorker("por", 1, {
            workerPath: "/ocr/worker.min.js",
            corePath: "/ocr/",
            langPath: "/ocr/",
            workerBlobURL: false,
          });
        }
        const viewport = page.getViewport({
          scale: Math.min(2.1, 2200 / Math.max(...page.view.map(Math.abs), 1)),
        });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        text = (await worker.recognize(canvas)).data.text;
        canvas.width = 0;
      }
      all.push({ page: i, text: text.trim() });
      page.cleanup();
    }
    return all;
  } finally {
    await worker?.terminate();
    await task.destroy();
  }
}
export function roles(pages: { page: number; text: string }[]) {
  const names = new Set<string>();
  for (const p of pages)
    for (const line of p.text.split("\n")) {
      const t = line.trim();
      if (
        t.length > 4 &&
        t.length < 180 &&
        /^(?:\d+[.\d]*\s+)?(?:cargo\s*(?:\d|:)|especialidade\s*[:–-]|analista\s+(?:judici|de |em )|técnico\s+(?:judici|de |em ))/i.test(
          t,
        )
      )
        names.add(t);
    }
  return [...names];
}
export function forRole(
  pages: { page: number; text: string }[],
  chosen: string,
) {
  const headings = roles(pages);
  let include = true;
  const lines = [];
  for (const page of pages)
    for (const raw of page.text.split("\n")) {
      const line = raw.trim();
      if (chosen && headings.includes(line)) include = line === chosen;
      if (/CONHECIMENTOS (BÁSICOS|GERAIS|COMUNS)/i.test(line)) include = true;
      if (include && line && line !== chosen) lines.push(line);
    }
  return lines.join("\n");
}
