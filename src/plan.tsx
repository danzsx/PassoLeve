import {
  Check,
  ChevronRight,
  Layers,
  MoveRight,
  Network,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  Settings2,
  Shield,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Bar, Dialog, Field, Header, Toc, examName, useApp } from "./context";
import {
  type Draft,
  type Entry,
  type Mode,
  type Slot,
  type Subject,
  type Topic,
  cycleInfo,
  duration,
  id,
  items,
  move,
  now,
  short,
  stats,
  subject,
  topic,
} from "./model";
import { NewProject } from "./project";
import { Finish, StartForm } from "./session";
export const week = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const modes: Mode[] = ["Trilha", "Ciclo", "Cronograma", "Livre"];
export const statusNames = {
  done: "Concluído",
  active: "Em andamento",
  review: "Em revisão",
  new: "Não iniciado",
};
export function SubjectForm({ value }: { value?: Subject }) {
  const { x, close, save } = useApp();
  const [s, set] = useState(value || subject(x.id, ""));
  return (
    <Dialog title={value ? "Editar disciplina" : "Nova disciplina"}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!s.name.trim()) return;
          const list: Entry[] = [{ ...s, name: s.name.trim() }];
          if (x.blocks.length && (!value || value.weight !== s.weight))
            list.push({ ...x, blocks: [], base: now(), position: 0 });
          if (await save(list)) close();
        }}
      >
        <Field label="Nome">
          <input
            required
            value={s.name}
            onChange={(e) => set({ ...s, name: e.target.value })}
          />
        </Field>
        <Field label="Peso no ciclo (0 para excluir do ciclo)">
          <input
            type="number"
            min="0"
            max="10"
            value={s.weight}
            onChange={(e) => set({ ...s, weight: +e.target.value })}
          />
        </Field>
        {x.blocks.length > 0 && (
          <small>
            Alterar os pesos ou incluir uma disciplina inicia uma nova sequência
            a partir dos pesos atuais. O histórico fica preservado.
          </small>
        )}
        <button className="primary">Salvar disciplina</button>
      </form>
    </Dialog>
  );
}
export function TopicForm({ value, s }: { value?: Topic; s: string }) {
  const { close, save, topics } = useApp();
  const [t, set] = useState(value || topic(s, ""));
  return (
    <Dialog title={value ? "Editar conteúdo" : "Novo conteúdo"}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            t.name.trim() &&
            (await save([
              { ...t, name: t.name.trim(), due: t.due || undefined },
            ]))
          )
            close();
        }}
      >
        <Field label="Conteúdo">
          <input
            value={t.name}
            required
            onChange={(e) => set({ ...t, name: e.target.value })}
          />
        </Field>
        <Field label="Grupo ou subtópico (opcional)">
          <input
            value={t.group}
            list="groups"
            onChange={(e) => set({ ...t, group: e.target.value })}
          />
          <datalist id="groups">
            {Array.from(
              new Set(
                topics
                  .filter((a) => a.subject === s && a.group)
                  .map((a) => a.group),
              ),
            ).map((g) => (
              <option key={g}>{g}</option>
            ))}
          </datalist>
        </Field>
        <Field label="Situação">
          <select
            value={t.status}
            onChange={(e) =>
              set({ ...t, status: e.target.value as Topic["status"] })
            }
          >
            {Object.entries(statusNames).map(([key, val]) => (
              <option key={key} value={key}>
                {val}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Lembrar de rever o conteúdo">
          <input
            type="date"
            value={t.due || ""}
            onChange={(e) => set({ ...t, due: e.target.value })}
          />
        </Field>
        <Field label="Anotações">
          <textarea
            rows={4}
            value={t.notes}
            onChange={(e) => set({ ...t, notes: e.target.value })}
          />
        </Field>
        {t.legacy?.checklist?.map((item: any, i: number) => (
          <label className="check" key={i}>
            <input
              type="checkbox"
              checked={!!item.done}
              onChange={(e) =>
                set({
                  ...t,
                  legacy: {
                    ...t.legacy,
                    checklist: t.legacy.checklist.map((k: any, j: number) =>
                      i === j ? { ...k, done: e.target.checked } : k,
                    ),
                  },
                })
              }
            />
            {item.label}
          </label>
        ))}
        <button className="primary">Salvar conteúdo</button>
      </form>
    </Dialog>
  );
}
function MoveForm({ t }: { t: Topic }) {
  const { db, x, exams, close, save } = useApp();
  const [dest, set] = useState(exams.find((v) => v.id !== x.id)?.id || x.id),
    [s, choose] = useState("");
  const subs = items(db, "subject").filter(
    (v) => v.exam === dest && v.id !== t.subject,
  );
  return (
    <Dialog title="Mover conteúdo">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const target = subs.find((v) => v.id === s);
          if (
            target &&
            (await save(
              move(db, t, target),
              "Conteúdo e histórico transferidos.",
            ))
          )
            close();
        }}
      >
        <p>
          “{t.name}” sairá da disciplina atual. As sessões, questões, revisões e
          anotações desse conteúdo irão junto.
        </p>
        <Field label="Concurso de destino">
          <select
            value={dest}
            onChange={(e) => {
              set(e.target.value);
              choose("");
            }}
          >
            {exams.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Disciplina de destino">
          <select value={s} required onChange={(e) => choose(e.target.value)}>
            <option value="">Escolha uma disciplina</option>
            {subs.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        {!subs.length && (
          <small>Cadastre uma disciplina de destino primeiro.</small>
        )}
        <button className="primary" disabled={!s}>
          Confirmar transferência
        </button>
      </form>
    </Dialog>
  );
}
export function ScheduleForm({ entry }: { entry?: Slot }) {
  const { subjects, save, close, x } = useApp();
  const [sl, set] = useState<Slot>(
    entry || {
      kind: "slot",
      id: id("slot"),
      subject: subjects[0]?.id || "",
      topic: "",
      time: "08:00",
      minutes: x.minutes,
      day: new Date().getDay(),
    },
  );
  return (
    <Dialog title="Horário semanal">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await save([sl])) close();
        }}
      >
        <Toc
          s={sl.subject}
          t={sl.topic}
          onChange={(s, t) => set({ ...sl, subject: s, topic: t })}
        />
        <div className="pair">
          <Field label="Dia da semana">
            <select
              value={sl.day}
              onChange={(e) => set({ ...sl, day: +e.target.value })}
            >
              {week.map((d, i) => (
                <option value={i} key={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Início">
            <input
              type="time"
              required
              value={sl.time}
              onChange={(e) => set({ ...sl, time: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Minutos">
          <input
            type="number"
            required
            min="1"
            max="1440"
            value={sl.minutes || ""}
            onChange={(e) => set({ ...sl, minutes: +e.target.value })}
          />
        </Field>
        <div className="spread">
          {entry && (
            <button
              type="button"
              className="quiet"
              onClick={async () => {
                if (await save([{ ...entry, removed: true }])) close();
              }}
            >
              <Trash2 />
              Retirar horário
            </button>
          )}
          <button className="primary">Salvar horário</button>
        </div>
      </form>
    </Dialog>
  );
}
function ModeForm() {
  const { x, save, close } = useApp(),
    [v, set] = useState(x);
  return (
    <Dialog title="Ajustar plano">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (v.name.trim() && (await save([v]))) close();
        }}
      >
        <Field label="Nome do concurso">
          <input
            required
            value={v.name}
            onChange={(e) => set({ ...v, name: e.target.value })}
          />
        </Field>
        <Field label="Data da prova">
          <input
            type="date"
            value={v.date}
            onChange={(e) => set({ ...v, date: e.target.value })}
          />
        </Field>
        <Field label="Modo de estudo">
          <select
            value={v.mode}
            onChange={(e) => set({ ...v, mode: e.target.value as Mode })}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <div className="pair">
          {(["budget", "minutes"] as const).map((p, i) => (
            <Field label={i ? "Minutos por sessão" : "Minutos por dia"} key={p}>
              <input
                required
                min="1"
                max="1440"
                type="number"
                value={v[p] || ""}
                onChange={(e) => set({ ...v, [p]: +e.target.value })}
              />
            </Field>
          ))}
        </div>
        <button className="primary">Salvar plano</button>
      </form>
    </Dialog>
  );
}
export function nextDraft(a: ReturnType<typeof useApp>): Draft | undefined {
  const { x, subjects, topics, sessions } = a;
  if (x.mode === "Cronograma" || x.mode === "Livre") return;
  if (x.mode === "Ciclo") {
    const b = cycleInfo(x, subjects, sessions).next;
    if (!b) return;
    return {
      mode: x.mode,
      subject: b.subject,
      topic:
        topics.find((t) => t.subject === b.subject && t.status !== "done")
          ?.id || "",
      minutes: b.minutes,
    };
  }
  const t = topics.find((t) => t.status !== "done");
  if (t)
    return {
      mode: x.mode,
      subject: t.subject,
      topic: t.id,
      minutes: x.minutes,
    };
}
function Planner() {
  const a = useApp(),
    { x, open, subjects, slots, db, sessions } = a;
  const cycle = cycleInfo(x, subjects, sessions),
    draft = nextDraft(a);
  return (
    <section className="paper mini stack">
      <div className="spread">
        <h3>
          {x.mode === "Ciclo"
            ? "Ciclo " + cycle.number
            : x.mode === "Livre"
              ? "Estudo livre"
              : x.mode}
        </h3>
        <button className="text" onClick={() => open(<ModeForm />)}>
          <Settings2 /> Ajustar plano
        </button>
      </div>
      {x.mode === "Cronograma" ? (
        <>
          {slots
            .slice()
            .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7))
            .map((v) => (
              <button
                className="row full"
                key={v.id}
                onClick={() => open(<ScheduleForm entry={v} />)}
              >
                <b>
                  {week[v.day]} · {v.time}
                </b>
                <span>{examName(db, v.topic || v.subject)}</span>
                <small>{duration(v.minutes)}</small>
                <Pencil />
              </button>
            ))}
          <button className="softBtn" onClick={() => open(<ScheduleForm />)}>
            <Plus />
            Adicionar horário
          </button>
        </>
      ) : (
        <>
          <div className="spread">
            <p>
              {draft
                ? (x.mode === "Ciclo"
                    ? "Bloco " +
                      (cycle.position + 1) +
                      " de " +
                      cycle.blocks.length +
                      " · "
                    : "Próximo conteúdo · ") +
                  examName(db, draft.topic || draft.subject)
                : x.mode === "Livre"
                  ? "Escolha uma disciplina e siga no seu ritmo."
                  : x.mode === "Ciclo"
                    ? "Ative uma disciplina ajustando o peso."
                    : "Sem conteúdos pendentes."}
            </p>
            <button
              className="secondary"
              disabled={!subjects.length}
              onClick={() => open(<StartForm draft={draft} />)}
            >
              <Play />
              Estudar
            </button>
          </div>
          {x.mode === "Ciclo" && cycle.blocks.length > 0 && (
            <details>
              <summary>Ver sequência</summary>
              {cycle.blocks.map((b, i) => (
                <div
                  className={"row " + (cycle.position === i ? "bold" : "")}
                  key={i}
                >
                  {i + 1}. {examName(db, b.subject)} · {duration(b.minutes)}
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
function TopicDetail({ t }: { t: Topic }) {
  const { sessions, save, open, x, timer } = useApp();
  const list = sessions.filter((s) => s.topic === t.id),
    n = stats([t], list);
  return (
    <div className="soft stack">
      {t.group && <small>{t.group}</small>}
      <div className="spread">
        <b>{statusNames[t.status]}</b>
        <small>{duration(n.minutes)} de estudo</small>
      </div>
      <span>
        {n.q
          ? n.c +
            " acertos · " +
            n.wrong +
            " erros · " +
            n.accuracy +
            " de acerto"
          : "Sem questões registradas"}
      </span>
      {t.notes && <p className="pre">{t.notes}</p>}
      {t.legacy?.difficulties && <p>{t.legacy.difficulties}</p>}
      {t.due && (
        <p>
          Revisão em {short(t.due)}{" "}
          <button
            className="text"
            onClick={() => save([{ ...t, due: undefined }])}
          >
            Marcar como revista
          </button>
        </p>
      )}
      <div className="line wrap">
        <button
          className="primary"
          disabled={!!timer}
          onClick={() =>
            open(
              <StartForm
                draft={{
                  subject: t.subject,
                  topic: t.id,
                  minutes: x.minutes,
                  mode: x.mode === "Trilha" ? "Trilha" : "Livre",
                }}
              />,
            )
          }
        >
          <Play />
          Estudar
        </button>
        <button
          className="secondary"
          onClick={() =>
            save([{ ...t, status: t.status === "done" ? "active" : "done" }])
          }
        >
          <Check />
          {t.status === "done" ? "Reabrir" : "Concluir"}
        </button>
        <button
          className="quiet"
          onClick={() => open(<TopicForm value={t} s={t.subject} />)}
        >
          <Pencil />
          Editar
        </button>
        <button
          disabled={timer?.topic === t.id}
          className="quiet"
          onClick={() => open(<MoveForm t={t} />)}
        >
          <MoveRight />
          Mover
        </button>
      </div>
      {!!list.length && (
        <details>
          <summary>Histórico · {list.length} sessões</summary>
          {list.map((s) => (
            <button
              className="row full"
              key={s.id}
              onClick={() => open(<Finish existing={s} />)}
            >
              {short(s.start)} · {duration(s.minutes)}{" "}
              <small>{s.notes || s.mode}</small>
              <Pencil />
            </button>
          ))}
        </details>
      )}
    </div>
  );
}
export function Plan() {
  const { subjects, topics, sessions, x, open } = useApp();
  const [selected, set] = useState(subjects[0]?.id || ""),
    [expanded, expand] = useState(""),
    [current, pick] = useState("");
  const active = subjects.find((s) => s.id === selected) || subjects[0],
    all = stats(topics, sessions);
  function content(s: Subject) {
    const ts = topics.filter((t) => t.subject === s.id),
      counts = stats(
        ts,
        sessions.filter((t) => t.subject === s.id),
      );
    const groups = Array.from(new Set(ts.map((v) => v.group)));
    return (
      <div className="content">
        <div className="spread">
          <h2>{s.name}</h2>
          <button
            className="ico"
            aria-label="Editar disciplina"
            onClick={() => open(<SubjectForm value={s} />)}
          >
            <Pencil />
          </button>
        </div>
        <p>
          {counts.q
            ? counts.c +
              " acertos · " +
              counts.wrong +
              " erros · " +
              counts.accuracy +
              " de acerto"
            : "Sem questões registradas"}{" "}
          · {duration(counts.minutes)}
        </p>
        {groups.map((g) => {
          const children = ts.filter((t) => t.group === g),
            gs = stats(children, []);
          return (
            <div key={g}>
              {g && (
                <div className="group">
                  <small>{g}</small>
                  <Bar done={gs.done} total={gs.total} />
                  <small>
                    {gs.done}/{gs.total}
                  </small>
                </div>
              )}
              {children.map((t) => (
                <div key={t.id}>
                  <button
                    className="row full topic"
                    aria-expanded={t.id === current}
                    onClick={() => pick(t.id === current ? "" : t.id)}
                  >
                    <i className={"dot " + t.status} />
                    <span>{t.name}</span>
                    <small>{statusNames[t.status]}</small>
                    <ChevronRight />
                  </button>
                  {t.id === current && <TopicDetail t={t} />}
                </div>
              ))}
            </div>
          );
        })}
        <button
          className="text spaced"
          onClick={() => open(<TopicForm s={s.id} />)}
        >
          <Plus />
          Adicionar conteúdo
        </button>
      </div>
    );
  }
  return (
    <>
      <Header
        title="Plano"
        subtitle={x.name + (x.date ? " · Prova em " + short(x.date) : "")}
      >
        <button
          className="secondary"
          onClick={() => open(<NewProject append />)}
        >
          <Plus />
          Adicionar edital
        </button>
      </Header>
      <Planner />
      <div className="cover spread">
        <b>Cobertura do edital</b>
        <Bar done={all.done} total={all.total} />
        <strong>{all.coverage}</strong>
        <small>
          {all.done} de {all.total} tópicos
        </small>
      </div>
      <div className="columns plan">
        <section className="paper">
          <div className="spread">
            <h2>Disciplinas</h2>
            <button
              className="ico"
              aria-label="Nova disciplina"
              onClick={() => open(<SubjectForm />)}
            >
              <Plus />
            </button>
          </div>
          {subjects.map((s, i) => {
            const n = stats(
              topics.filter((t) => t.subject === s.id),
              [],
            );
            const Icon = [Network, Shield, NotebookPen, Layers][i % 4];
            return (
              <div key={s.id}>
                <button
                  className={
                    "subject " +
                    (active.id === s.id ? "selected " : "") +
                    (expanded === s.id ? "expanded" : "")
                  }
                  onClick={() => {
                    set(s.id);
                    expand(expanded === s.id ? "" : s.id);
                    pick("");
                  }}
                >
                  <span className={"badge " + ["", "lilac", "sand"][i % 3]}>
                    <Icon />
                  </span>
                  <span>
                    <b>{s.name}</b>
                    <small>
                      {n.total ? n.done + " de " + n.total : "Sem tópicos"}
                    </small>
                  </span>
                  <ChevronRight />
                  <div className="line">
                    <Bar done={n.done} total={n.total} />
                    <small>{n.coverage}</small>
                  </div>
                </button>
                {expanded === s.id && (
                  <div className="mobile">{content(s)}</div>
                )}
              </div>
            );
          })}
          <button className="text spaced" onClick={() => open(<SubjectForm />)}>
            <Plus />
            Nova disciplina
          </button>
        </section>
        {active && (
          <section className="paper desktop">{content(active)}</section>
        )}
      </div>
    </>
  );
}
