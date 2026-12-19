import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshEntries, parseBackup, summarize } from "../src/importer";
import { items, scope, stats, type DB } from "../src/model";
const parsed = parseBackup(readFileSync(process.argv[2], "utf8"));
const restored = parseBackup(
  JSON.stringify({
    appName: "Passo Leve",
    version: 1,
    entries: parsed.entries,
    active: parsed.active,
  }),
);
assert.deepEqual(summarize(parsed.entries), summarize(restored.entries));
const db: DB = Object.fromEntries(parsed.entries.map((v) => [v.id, v]));
console.log({
  source: parsed.source,
  excluded: parsed.excluded,
  alerts: parsed.warnings.length,
  ...summarize(parsed.entries),
  duplicates: freshEntries(db, parsed.entries).length,
});
for (const x of items(db, "exam")) {
  const { topics, sessions, subjects } = scope(db, x.id);
  console.log({
    disciplines: subjects.length,
    ...stats(topics, sessions),
    cycleBlocks: x.blocks.length,
    unlinked: x.blocks.filter((b) => !db[b.subject]).length,
  });
}
