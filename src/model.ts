import { createEmptyCard, fsrs } from "ts-fsrs";
export type Mode = "Livre" | "Ciclo" | "Cronograma" | "Trilha";
export type Grade = 1 | 2 | 3 | 4;
export type Kind =
  | "exam"
  | "subject"
  | "topic"
  | "session"
  | "mistake"
  | "attempt"
  | "slot"
  | "pref";
type Basic = {
  id: string;
  kind: Kind;
  stamp?: string;
  removed?: boolean;
  legacy?: any;
};
export type Exam = Basic & {
  kind: "exam";
  name: string;
  date: string;
  mode: Mode;
  budget: number;
  minutes: number;
  blocks: { subject: string; minutes: number }[];
  position: number;
  cycle: number;
  base?: string;
};
export type Subject = Basic & {
  kind: "subject";
  name: string;
  exam: string;
  weight: number;
  order: number;
};
export type Topic = Basic & {
  kind: "topic";
  name: string;
  subject: string;
  group: string;
  order: number;
  status: "new" | "active" | "done" | "review";
  notes: string;
  questions: number;
  correct: number;
  due?: string;
};
export type Session = Basic & {
  kind: "session";
  subject: string;
  topic: string;
  mode: Mode;
  start: string;
  end: string;
  minutes: number;
  questions: number;
  correct: number;
  notes: string;
  skipped?: boolean;
  slot?: string;
  advance?: boolean;
  level?: string;
};
export type Slot = Basic & {
  kind: "slot";
  subject: string;
  topic: string;
  time: string;
  minutes: number;
  day: number;
};
export type Mistake = Basic & {
  kind: "mistake";
  subject: string;
  topic: string;
  session: string;
  description: string;
  solution: string;
  why: string;
  url: string;
  image?: string;
  created: string;
  closed: boolean;
  due: string;
  round?: string;
};
export type Attempt = Basic & {
  kind: "attempt";
  item: string;
  round: string;
  at: string;
  grade: Grade;
};
export type Pref = Basic & {
  kind: "pref";
  morning: string;
  evening: string;
  enabled: boolean;
  zone: string;
};
export type Entry =
  Exam | Subject | Topic | Session | Mistake | Attempt | Slot | Pref;
export type DB = Record<string, Entry>;
export type Draft = {
  subject: string;
  topic: string;
  mode: Mode;
  slot?: string;
  minutes: number;
};
export type Timer = Draft & { start: string; elapsed: number; running: number };
export const id = (prefix: string) => prefix + "_" + crypto.randomUUID();
export const now = () => new Date().toISOString();
export const day = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const plus = (d: Date, n: number) => {
  const a = new Date(d);
  a.setDate(d.getDate() + n);
  return a;
};
export const dateOf = (v: string) =>
  new Date(v.length === 10 ? v + "T12:00:00" : v);
export const short = (v: string) =>
  dateOf(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
export const dayOf = (v: string) => day(dateOf(v));
export const duration = (m: number) => {
  const n = Math.round(m);
  return n >= 60
    ? Math.floor(n / 60) + "h" + (n % 60 ? String(n % 60).padStart(2, "0") : "")
    : n + " min";
};
export const rate = (a: number, b: number) =>
  b
    ? ((a * 100) / b).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) +
      "%"
    : "—";
export const sum = <T>(a: T[], f: (x: T) => number) =>
  a.reduce((n, x) => n + f(x), 0);
export const items = <K extends Kind>(db: DB, k: K) =>
  Object.values(db).filter((v) => v.kind === k && !v.removed) as Extract<
    Entry,
    { kind: K }
  >[];
export const pref = (): Pref => ({
  kind: "pref",
  id: "prefs",
  enabled: false,
  morning: "08:00",
  evening: "17:00",
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});
export const exam = (name: string): Exam => ({
  kind: "exam",
  id: id("exam"),
  name,
  date: "",
  minutes: 40,
  budget: 90,
  blocks: [],
  cycle: 1,
  position: 0,
  mode: "Livre",
});
export const subject = (
  exam: string,
  name: string,
  order = Date.now(),
): Subject => ({
  kind: "subject",
  id: id("sub"),
  exam,
  name,
  order,
  weight: 1,
});
export const topic = (
  subject: string,
  name: string,
  group = "",
  order = Date.now(),
): Topic => ({
  kind: "topic",
  id: id("topic"),
  name,
  subject,
  group,
  order,
  status: "new",
  notes: "",
  correct: 0,
  questions: 0,
});
export const newMistake = (s: string, t: string, session = ""): Mistake => ({
  kind: "mistake",
  id: id("err"),
  subject: s,
  topic: t,
  session,
  description: "",
  solution: "",
  url: "",
  why: "",
  created: now(),
  due: day(plus(new Date(), 1)),
  closed: false,
});
export function scope(db: DB, x: string) {
  const subjects = items(db, "subject")
    .filter((a) => a.exam === x)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const ids = subjects.map((a) => a.id);
  const topics = items(db, "topic")
    .filter((t) => ids.includes(t.subject))
    .sort(
      (a, b) =>
        ids.indexOf(a.subject) - ids.indexOf(b.subject) ||
        a.order - b.order ||
        a.id.localeCompare(b.id),
    );
  const sessions = items(db, "session")
    .filter((s) => ids.includes(s.subject) && !s.skipped)
    .sort((a, b) => b.start.localeCompare(a.start));
  const mistakes = items(db, "mistake").filter((e) => ids.includes(e.subject));
  const slots = items(db, "slot")
    .filter((e) => ids.includes(e.subject))
    .sort((a, b) => a.time.localeCompare(b.time));
  return { subjects, topics, sessions, mistakes, slots };
}
export function stats(topics: Topic[], sessions: Session[], includeOld = true) {
  const prior = includeOld ? topics : [];
  const q = sum(prior, (t) => t.questions) + sum(sessions, (s) => s.questions);
  const c = sum(prior, (t) => t.correct) + sum(sessions, (s) => s.correct);
  const done = topics.filter((t) => t.status === "done").length;
  return {
    q,
    c,
    wrong: q - c,
    accuracy: rate(c, q),
    minutes: sum(sessions, (s) => s.minutes),
    done,
    total: topics.length,
    coverage: rate(done, topics.length),
  };
}
export function move(db: DB, t: Topic, dest: Subject): Entry[] {
  const changes: Entry[] = [{ ...t, subject: dest.id, order: Date.now() }];
  for (const v of Object.values(db))
    if ("topic" in v && v.topic === t.id) {
      if (v.kind === "session")
        changes.push({
          ...v,
          subject: dest.id,
          advance: false,
          slot: undefined,
        });
      else changes.push({ ...v, subject: dest.id });
    }
  return changes;
}
export function cycleInfo(ex: Exam, subjects: Subject[], sessions: Session[]) {
  const available = subjects.filter((s) => s.weight > 0);
  const blocks = ex.blocks.length
    ? ex.blocks.filter((b) => subjects.some((s) => s.id === b.subject))
    : Array.from(
        { length: Math.max(0, ...available.map((s) => s.weight)) },
        (_, i) =>
          available
            .filter((s) => s.weight > i)
            .map((s) => ({ subject: s.id, minutes: ex.minutes })),
      ).flat();
  const pos =
    ex.position +
    sessions.filter((s) => s.advance && (!ex.base || s.end > ex.base)).length;
  return {
    blocks,
    next: blocks[pos % blocks.length],
    position: blocks.length ? pos % blocks.length : 0,
    number: ex.cycle + (blocks.length ? Math.floor(pos / blocks.length) : 0),
  };
}
const scheduler = fsrs({ enable_fuzz: false, enable_short_term: false });
export const labels = [
  "",
  "Não lembrei",
  "Com dificuldade",
  "Lembrei bem",
  "Muito fácil",
];
export function schedule(error: Mistake, all: Attempt[]) {
  const rows = all.filter((a) => a.item === error.id);
  let round = "first",
    due = error.due,
    card = createEmptyCard(new Date(error.created));
  const winners: Attempt[] = [];
  for (let n = 0; n <= rows.length; n++) {
    const same = rows
      .filter((a) => a.round === round)
      .sort(
        (a, b) =>
          a.grade - b.grade ||
          a.at.localeCompare(b.at) ||
          a.id.localeCompare(b.id),
      );
    if (!same.length) break;
    const winner = same[0];
    winners.push(winner);
    const at = new Date(
      Math.max(Date.parse(winner.at), card.last_review?.getTime() || 0),
    );
    card = scheduler.next(card, at, winner.grade).card;
    round = "r" + winners.length;
    due = day(card.due);
  }
  if (error.round === round) due = error.due;
  return { due, round, winners, rows };
}
export function weakTopic(
  topics: Topic[],
  sessions: Session[],
  date = new Date(),
) {
  const since = day(plus(date, -29)),
    today = day(date);
  return topics
    .filter((t) => t.status === "done" && !t.due)
    .map((t) => {
      const rows = sessions.filter(
        (s) =>
          s.topic === t.id &&
          !s.skipped &&
          s.questions > 0 &&
          dayOf(s.start) >= since &&
          dayOf(s.start) <= today,
      );
      const days = new Set(rows.map((s) => dayOf(s.start)));
      const q = sum(rows, (s) => s.questions),
        c = sum(rows, (s) => s.correct);
      return {
        topic: t,
        q,
        c,
        days: days.size,
        studied: days.has(today),
        score: q ? c / q : 1,
      };
    })
    .filter((v) => !v.studied && v.days >= 2 && v.q >= 20 && v.score < 0.7)
    .sort((a, b) => a.score - b.score || b.q - a.q)[0];
}
export function insight(sessions: Session[], subjects: Subject[]) {
  for (const sub of subjects) {
    const sample = sessions.filter(
      (s) =>
        s.subject === sub.id && s.questions && s.topic && !s.legacy && s.level,
    );
    const group = (s: Session) => {
      const h = new Date(s.start).getHours();
      return h < 12 ? "manhã" : h < 18 ? "tarde" : "noite";
    };
    for (const key of new Set(sample.map((s) => s.topic + "|" + s.level))) {
      const rows = sample.filter((s) => s.topic + "|" + s.level === key);
      const periods = ["manhã", "tarde", "noite"]
        .map((label) => {
          const list = rows.filter((s) => group(s) === label);
          const q = sum(list, (s) => s.questions),
            c = sum(list, (s) => s.correct);
          const days = Array.from(new Set(list.map((s) => dayOf(s.start)))).map(
            (d) => {
              const a = list.filter((s) => dayOf(s.start) === d);
              return sum(a, (s) => s.correct) / sum(a, (s) => s.questions);
            },
          );
          return { label, q, c, days, score: q ? c / q : 0 };
        })
        .filter((p) => p.days.length >= 3 && p.q >= 30)
        .sort((a, b) => b.score - a.score);
      if (periods.length < 2) continue;
      const high = periods[0],
        low = periods.at(-1)!;
      if (
        high.score - low.score >= 0.12 &&
        high.days.filter((v) => v > low.score).length >=
          Math.ceil((high.days.length * 2) / 3) &&
        low.days.filter((v) => v < high.score).length >=
          Math.ceil((low.days.length * 2) / 3)
      ) {
        return {
          subject: sub,
          topic: rows[0].topic,
          high,
          low,
          key: key + "|" + high.label + low.label,
        };
      }
    }
  }
}
export function demo() {
  const x = exam("Analista de TI");
  x.mode = "Trilha";
  const a = [
    "Redes de computadores",
    "Segurança da informação",
    "Língua Portuguesa",
  ].map((v, i) => subject(x.id, v, i));
  const topics: Topic[] = [],
    sessions: Session[] = [],
    errors: Mistake[] = [];
  const names = [
    [
      "Modelo OSI",
      "TCP/IP",
      "DNS",
      "Endereçamento IPv4",
      "Roteamento",
      "Redes sem fio",
    ],
    [
      "Criptografia",
      "Gestão de riscos",
      "Controle de acesso",
      "Segurança de redes",
      "Autenticação",
    ],
    ["Interpretação de textos", "Concordância", "Regência", "Pontuação"],
  ];
  a.forEach((v, i) => {
    names[i].forEach((name, j) => {
      const t = topic(
        v.id,
        name,
        ["Infraestrutura", "Fundamentos", "Gramática e texto"][i],
        j,
      );
      topics.push(t);
      t.status = j < 2 ? "done" : j === 2 ? "active" : "new";
      if (j < 3)
        for (let k = 0; k < 5; k++) {
          const d = plus(new Date(), -(i * 2 + j + k * 4 + 1));
          d.setHours(9 + i * 4, 0, 0);
          sessions.push({
            kind: "session",
            id: id("s"),
            subject: v.id,
            topic: t.id,
            mode: "Livre",
            start: d.toISOString(),
            end: new Date(+d + 2400000).toISOString(),
            minutes: 40,
            questions: 10,
            correct: 6 + ((k + i + j) % 5),
            notes: "",
          });
        }
    });
  });
  [
    [
      "Qual camada do modelo OSI faz o roteamento?",
      "A terceira camada, a de rede.",
    ],
    ["Qual protocolo garante a entrega ordenada?", "TCP."],
    [
      "O que faz o DNS?",
      "Converte nomes de domínio em endereços IP, entre outras funções.",
    ],
  ].forEach(([description, solution], i) =>
    errors.push({
      ...newMistake(a[0].id, topics[i].id, sessions[i * 5].id),
      description,
      solution,
      due: day(),
    }),
  );
  return {
    active: x.id,
    entries: [x, ...a, ...topics, ...sessions, ...errors] as Entry[],
  };
}
