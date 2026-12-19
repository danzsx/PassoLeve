import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBackup } from "../src/importer";
import { day, demo, plus, pref, scope, weakTopic, type DB } from "../src/model";
import { reminders } from "../src/reminders";
test("resumo de domingo, silêncio sem pendência e horários locais", () => {
  const { entries } = demo();
  const db: DB = Object.fromEntries(entries.map((v) => [v.id, v]));
  const date = new Date(2026, 11, 20, 8, 2);
  const p = { ...pref(), enabled: true };
  assert.equal(reminders(db, p, date).length, 1);
  assert.match(reminders(db, p, date)[0].body, /7 dias/);
  date.setHours(12);
  assert.deepEqual(reminders(db, p, date), []);
  date.setHours(17);
  for (const e of entries) if (e.kind === "mistake") e.due = day(date);
  assert.equal(reminders(db, p, date)[0].tag, "evening");
  for (const e of entries) if (e.kind === "mistake") e.closed = true;
  assert.deepEqual(reminders(db, p, date), []);
});
test("sugestão de reforço requer dois dias e vinte questões e respeita a prática de hoje", () => {
  const { entries, active } = demo();
  const { topics, sessions } = scope(
    Object.fromEntries(entries.map((v) => [v.id, v])),
    active,
  );
  const list = [1, 2].map((n) => ({
    ...sessions[0],
    topic: topics[0].id,
    questions: 10,
    correct: 5,
    start: plus(new Date(), -n).toISOString(),
  }));
  assert.equal(weakTopic(topics, list.slice(1)), undefined);
  assert.equal(weakTopic(topics, list)?.q, 20);
  list[0].start = new Date().toISOString();
  assert.equal(weakTopic(topics, list), undefined);
});
test("backup próprio rejeita URLs em campos de imagem", () => {
  const { entries, active } = demo();
  const e = entries.find((r) => r.kind === "mistake")!;
  e.image = "https://example.invalid/image.png";
  assert.throws(
    () =>
      parseBackup(
        JSON.stringify({ appName: "Passo Leve", version: 1, active, entries }),
      ),
    /Anexo/,
  );
});
