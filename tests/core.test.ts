import assert from "node:assert/strict";
import { test } from "node:test";
import { freshEntries, parseBackup, summarize } from "../src/importer";
import {
  demo,
  insight,
  move,
  newMistake,
  schedule,
  scope,
  stats,
  subject,
  type Attempt,
  type DB,
  type Session,
} from "../src/model";
test("TC: não duplica agregados nem atribui arquivados por nome", () => {
  const d = {
    appName: "TotalControle",
    formatVersion: "2.0.0",
    exams: [{ id: "x", name: "Edital" }],
    disciplines: [
      {
        id: "a",
        name: "TI",
        examId: "x",
        levels: [
          {
            modules: [
              {
                contents: [
                  {
                    id: "t",
                    title: "Redes",
                    exercisesDone: 12,
                    exercisesCorrect: 9,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    sessions: ["a", "b"].map((disciplineId) => ({
      id: "s" + disciplineId,
      disciplineId,
      disciplineName: "TI",
      contentId: "t",
      startedAt: "2026-06-01T10:00Z",
      endedAt: "2026-06-01T10:10Z",
      studiedMinutes: 10,
    })),
    errors: [],
    operationLogs: [{ action: "arquivar_disciplina", entityId: "b" }],
  };
  const p = parseBackup(JSON.stringify(d)),
    r = summarize(p.entries);
  assert.equal(p.excluded, 1);
  assert.equal(r.minutes, 10);
  assert.equal(r.q, 12);
  assert.equal(r.c, 9);
  assert.equal(
    freshEntries(Object.fromEntries(p.entries.map((x) => [x.id, x])), p.entries)
      .length,
    0,
  );
  assert.throws(() => parseBackup('{"appName":"wrong"}'));
});
test("duas respostas offline, uma data determinística e maior dificuldade", () => {
  const e = newMistake("a", "b");
  e.created = "2026-01-01T09:00:00Z";
  const a: Attempt = {
      kind: "attempt",
      id: "a1",
      item: e.id,
      round: "first",
      at: "2026-01-02T09:00:00Z",
      grade: 1,
    },
    b: Attempt = { ...a, id: "a2", at: "2026-01-02T15:00:00Z", grade: 3 };
  const x = schedule(e, [a, b]),
    y = schedule(e, [b, a]);
  assert.equal(x.due, y.due);
  assert.deepEqual(x.winners, [a]);
  assert.equal(x.rows.length, 2);
  assert.equal(
    schedule(e, [
      a,
      b,
      { ...b, id: "a3", round: x.round, at: "2026-01-06T12:00:00Z" },
    ]).winners.length,
    2,
  );
});
test("mover conteúdo leva sessões e erros sem duplicar", () => {
  const d = demo(),
    db: DB = Object.fromEntries(d.entries.map((t) => [t.id, t]));
  const f = scope(db, d.active),
    dest = subject("outro", "Redes");
  db[dest.id] = dest;
  for (const v of move(db, f.topics[0], dest)) db[v.id] = v;
  const a = scope(db, d.active),
    b = scope(db, "outro");
  assert.equal(a.sessions.length + b.sessions.length, f.sessions.length);
  assert.equal(b.mistakes.length, 1);
  assert.equal(
    stats(f.topics, f.sessions).q,
    stats(a.topics, a.sessions).q + stats(b.topics, b.sessions).q,
  );
});
test("sugestão exige evidência e ignora revisão e legado", () => {
  const d = demo(),
    { sessions, subjects } = scope(
      Object.fromEntries(d.entries.map((t) => [t.id, t])),
      d.active,
    );
  const rows: Session[] = [1, 2, 3].flatMap((i) =>
    [8, 20].map((h) => ({
      ...sessions[0],
      questions: 10,
      correct: h === 8 ? 5 : 9,
      level: "Média",
      start: new Date(2026, 3, i, h).toISOString(),
    })),
  );
  assert.equal(insight(rows.slice(0, 2), subjects), undefined);
  assert.equal(insight(rows, subjects)?.high.label, "noite");
  assert.equal(
    insight(
      rows.map((s) => ({ ...s, legacy: {} })),
      subjects,
    ),
    undefined,
  );
});
