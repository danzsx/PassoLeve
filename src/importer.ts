import {
  day,
  dayOf,
  exam,
  items,
  newMistake,
  stats,
  subject,
  topic,
  type DB,
  type Entry,
  type Mode,
  type Topic,
} from "./model";
type Raw = Record<string, any>;
export type ImportResult = {
  entries: Entry[];
  active: string;
  excluded: number;
  warnings: string[];
  source: string;
};
const validDate = (s: string) =>
  typeof s === "string" && Number.isFinite(Date.parse(s));
const list = (v: any): Raw[] => {
  if (!Array.isArray(v)) throw Error("Estrutura incompleta no arquivo.");
  return v;
};
const num = (v: any) => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0)
    throw Error("Valor de tempo ou questões inválido.");
  return v;
};
const text = (v: any) => (typeof v === "string" ? v : "");
const name = (v: any) => {
  if (!text(v).trim()) throw Error("Nome ausente no arquivo.");
  return v.trim() as string;
};
const key = (v: any) => {
  if (!/^[a-zA-Z0-9_-]{1,150}$/.test(name(v)))
    throw Error("Identificador inválido no backup.");
  return "tc_" + v;
};
const omit = (obj: Raw, k: string) =>
  Object.fromEntries(Object.entries(obj).filter(([p]) => p !== k));
export function parseBackup(raw: string): ImportResult {
  const d = JSON.parse(raw.replace(/^\uFEFF/, "")) as Raw;
  if (d.appName === "Passo Leve" && d.version === 1) {
    const entries = list(d.entries) as Entry[];
    if (
      entries.some(
        (v) =>
          !v ||
          ![
            "exam",
            "subject",
            "session",
            "topic",
            "mistake",
            "slot",
            "attempt",
          ].includes(v.kind) ||
          !/^\w[\w-]+$/.test(v.id) ||
          ["__proto__", "constructor", "prototype"].includes(v.id),
      )
    )
      throw Error("Dados incompatíveis.");
    for (const v of entries) {
      if (
        typeof v.id !== "string" ||
        v.id.length > 256 ||
        v.id === "prefs" ||
        v.removed
      )
        throw Error("Registro inválido.");
      if (["exam", "subject", "topic"].includes(v.kind)) name((v as Raw).name);
      if (["topic", "session", "mistake", "slot"].includes(v.kind))
        name((v as Raw).subject);
      if (v.kind === "subject") name(v.exam);
      if (v.kind === "attempt") name(v.item);
      if (
        v.kind === "slot" &&
        (!/^\d{2}:\d{2}$/.test(v.time) || num(v.day) > 6 || !num(v.minutes))
      )
        throw Error("Horário inválido.");
      if (v.kind === "mistake") {
        if (
          !validDate(v.created) ||
          !validDate(v.due) ||
          typeof v.description !== "string" ||
          typeof v.solution !== "string" ||
          typeof v.why !== "string" ||
          typeof v.url !== "string"
        )
          throw Error("Erro de caderno inválido.");
        if (
          v.image &&
          (typeof v.image !== "string" ||
            v.image.length > 7000000 ||
            !/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(v.image))
        )
          throw Error("Anexo inválido no caderno.");
      }
      if (
        v.kind === "topic" &&
        (!["done", "active", "review", "new"].includes(v.status) ||
          typeof v.notes !== "string" ||
          typeof v.group !== "string" ||
          (v.due && !validDate(v.due)))
      )
        throw Error("Tópico inválido.");
      if (v.kind === "session" || v.kind === "topic") {
        if (num(v.correct) > num(v.questions))
          throw Error("Acertos inválidos.");
      }
      if (v.kind === "session") {
        num(v.minutes);
        if (!validDate(v.start)) throw Error("Data inválida.");
      }
      if (
        v.kind === "exam" &&
        (!Array.isArray(v.blocks) ||
          !["Ciclo", "Livre", "Trilha", "Cronograma"].includes(v.mode))
      )
        throw Error("Plano inválido.");
      if (v.kind === "subject" && num(v.weight) > 10)
        throw Error("Peso inválido.");
      if (
        v.kind === "attempt" &&
        (!validDate(v.at) || ![1, 2, 3, 4].includes(v.grade))
      )
        throw Error("Revisão inválida.");
    }
    const refs = new Map(entries.map((v) => [v.id, v.kind]));
    for (const v of entries)
      if (v.kind === "exam") {
        if (
          !num(v.minutes) ||
          !num(v.budget) ||
          v.blocks.some(
            (b) => !num(b.minutes) || refs.get(b.subject) !== "subject",
          )
        )
          throw Error("Plano incompleto.");
        num(v.position);
        num(v.cycle);
      }
    if (
      entries.length !== refs.size ||
      !entries.some((v) => v.kind === "exam") ||
      entries.some(
        (v) =>
          ("subject" in v && refs.get(v.subject) !== "subject") ||
          ("exam" in v && refs.get(v.exam) !== "exam") ||
          ("item" in v && refs.get(v.item) !== "mistake") ||
          ("topic" in v && v.topic && refs.get(v.topic) !== "topic"),
      )
    )
      throw Error("O arquivo contém vínculos inválidos.");
    return {
      source: "Passo Leve",
      entries,
      active: d.active,
      excluded: 0,
      warnings: [],
    };
  }
  if (d.appName !== "TotalControle" || d.formatVersion !== "2.0.0")
    throw Error("Selecione um backup TotalControle 2.0.0 ou Passo Leve.");
  const entries: Entry[] = [],
    warnings: string[] = [];
  let excluded = 0;
  const archived = new Set(
    list(d.operationLogs ?? [])
      .filter((l) =>
        ["arquivar_disciplina", "excluir_disciplina"].includes(l.action),
      )
      .map((l) => l.entityId),
  );
  const exams = list(d.exams).filter((x) => !x.deletedAt),
    exIds = new Set(exams.map((x) => x.id));
  const subs = list(d.disciplines).filter(
    (a) => !a.deletedAt && exIds.has(a.examId),
  );
  const ids = new Set(subs.map((v) => v.id)),
    topics = new Map<string, Topic>();
  if (!exams.length) throw Error("Não há concursos ativos no backup.");
  for (const x of exams) {
    const state = d.examCycles?.[x.id]?.cycleState,
      settings = d.examCycles?.[x.id]?.cycleSettings;
    const blocks = (state?.plan?.blocks || [])
      .filter((b: Raw) => ids.has(b.disciplineId))
      .map((b: Raw) => ({
        subject: key(b.disciplineId),
        minutes: num(b.plannedMinutes),
      }));
    entries.push({
      ...exam(name(x.name)),
      id: key(x.id),
      date: text(x.targetDate),
      minutes: settings?.sessionMinutes || 40,
      blocks,
      mode: blocks.length ? "Ciclo" : "Livre",
      position: state?.position || 0,
      cycle: state?.cycleNumber || 1,
      legacy: { ...x, settings, completedCycles: state?.completedCycles },
    });
  }
  for (const a of subs) {
    const sub = subject(key(a.examId), name(a.name), a.sortOrder ?? 0);
    sub.id = key(a.id);
    sub.weight = a.inCycle ? Math.max(1, Math.min(10, a.weight || 1)) : 0;
    sub.legacy = {
      ...omit(a, "levels"),
      levels: a.levels.map((lv: Raw) => ({
        ...lv,
        modules: lv.modules.map((m: Raw) => omit(m, "contents")),
      })),
    };
    entries.push(sub);
    let index = 0;
    for (const lv of list(a.levels))
      for (const mod of list(lv.modules))
        for (const t of list(mod.contents)) {
          if (t.deletedAt) continue;
          const obj = topic(
            sub.id,
            name(t.title),
            [lv.title, mod.title].filter(Boolean).join(" › "),
            index++,
          );
          obj.id = key(t.id);
          obj.status =
            (
              {
                nao_iniciado: "new",
                em_andamento: "active",
                concluido: "done",
                revisao: "review",
              } as Record<string, Topic["status"]>
            )[t.status] || "new";
          obj.notes = text(t.notes);
          obj.questions = num(t.exercisesDone ?? 0);
          obj.correct = num(t.exercisesCorrect ?? 0);
          obj.legacy = t;
          if (obj.correct > obj.questions)
            throw Error("Mais acertos que questões em " + obj.name);
          if (validDate(t.nextReviewAt)) obj.due = dayOf(t.nextReviewAt);
          else if (t.markedForReview) obj.due = day();
          entries.push(obj);
          topics.set(t.id, obj);
        }
  }
  function linked(s: Raw) {
    if (ids.has(s.disciplineId)) return true;
    if (archived.has(s.disciplineId)) excluded++;
    else
      warnings.push(
        "Registro sem disciplina ativa: " + (text(s.disciplineName) || s.id),
      );
    return false;
  }
  function content(s: Raw) {
    if (!s.contentId) return "";
    const t = topics.get(s.contentId);
    if (t && t.subject === key(s.disciplineId)) return t.id;
    warnings.push("Mantido apenas na disciplina: " + (s.contentTitle || s.id));
    return "";
  }
  for (const s of list(d.sessions)) {
    if (!linked(s)) continue;
    if (!validDate(s.startedAt) || !validDate(s.endedAt))
      throw Error("Sessão com data inválida.");
    entries.push({
      kind: "session",
      id: key(s.id),
      subject: key(s.disciplineId),
      topic: content(s),
      start: s.startedAt,
      end: s.endedAt,
      minutes: num(s.studiedMinutes),
      questions: 0,
      correct: 0,
      skipped: s.status === "skipped",
      mode:
        (
          {
            ciclo: "Ciclo",
            trilha: "Trilha",
            cronograma: "Cronograma",
          } as Record<string, Mode>
        )[s.origin] || "Livre",
      notes: text(s.notes),
      legacy: s,
    });
  }
  for (const e of list(d.errors)) {
    if (e.deletedAt || !linked(e)) continue;
    entries.push({
      ...newMistake(key(e.disciplineId), content(e)),
      id: key(e.id),
      description: text(e.description),
      solution: text(e.correction),
      why: text(e.prevention),
      url: text(e.referenceQuestion?.link),
      created: e.createdAt,
      closed: !!e.overcomeAt || e.priority === "superado",
      due: validDate(e.nextReviewAt) ? dayOf(e.nextReviewAt) : day(),
      legacy: e,
    });
  }
  if (new Set(entries.map((e) => e.id)).size !== entries.length)
    throw Error("Há identificadores repetidos no backup.");
  return {
    entries,
    excluded,
    source: "TotalControle 2.0.0",
    warnings,
    active: exIds.has(d.activeExamId) ? key(d.activeExamId) : key(exams[0].id),
  };
}
export function summarize(entries: Entry[]) {
  const db = Object.fromEntries(entries.map((v) => [v.id, v])) as DB;
  const sessions = items(db, "session");
  return {
    ...stats(
      items(db, "topic"),
      sessions.filter((s) => !s.skipped),
    ),
    sessions: sessions.length,
    skipped: sessions.filter((s) => s.skipped).length,
    subjects: items(db, "subject").length,
    exams: items(db, "exam").length,
    mistakes: items(db, "mistake").length,
  };
}
export function freshEntries(db: DB, entries: Entry[]) {
  return entries
    .filter((e) => !Object.hasOwn(db, e.id))
    .map(({ stamp, ...e }) => e as Entry);
}
