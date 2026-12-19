import {
  BookOpen,
  Check,
  ChevronRight,
  Pause,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import {
  Clock,
  Dialog,
  Empty,
  examName,
  Field,
  Header,
  tick,
  Toc,
  useApp,
} from "./context";
import {
  day,
  duration,
  id,
  labels,
  newMistake,
  now,
  rate,
  schedule,
  short,
  type Attempt,
  type Draft,
  type Entry,
  type Grade,
  type Mistake,
  type Session,
} from "./model";
export function StartForm({ draft }: { draft?: Draft }) {
  const { subjects, x, start, timer, open } = useApp();
  const [d, set] = useState<Draft>(
    draft || {
      mode: "Livre",
      subject: subjects[0]?.id || "",
      topic: "",
      minutes: x.minutes,
    },
  );
  return (
    <Dialog title="Começar estudo">
      {timer ? (
        <p>
          Já existe uma sessão aberta. Você pode retomá-la na barra de estudo.
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(d);
          }}
        >
          <Toc
            s={d.subject}
            t={d.topic}
            lock={!!d.slot}
            onChange={(s, t) =>
              set({
                ...d,
                subject: s,
                topic: t,
                mode: d.subject !== s ? "Livre" : d.mode,
              })
            }
          />
          <Field label="Tempo planejado (minutos)">
            <input
              type="number"
              min="1"
              max="1440"
              value={d.minutes || ""}
              required
              onChange={(e) => set({ ...d, minutes: +e.target.value })}
            />
          </Field>
          <div className="spread">
            <button
              type="button"
              disabled={!d.subject}
              className="quiet"
              onClick={() => open(<Finish manual={d} />)}
            >
              Registrar sem cronômetro
            </button>
            <button className="primary" disabled={!subjects.length}>
              <Play />
              Iniciar
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
export function StudyBar() {
  const { timer: t, setTimer, db, open } = useApp();
  if (!t) return null;
  return (
    <div className="studybar">
      <div>
        <b>{examName(db, t.topic || t.subject)}</b>
        <small>
          {t.mode} · Meta de {duration(t.minutes)}
        </small>
      </div>
      <div className="line">
        <Clock timer={t} />
        <button
          className="ico"
          aria-label={t.running ? "Pausar" : "Retomar"}
          onClick={() =>
            setTimer({
              ...t,
              elapsed: tick(t),
              running: t.running ? 0 : Date.now(),
            })
          }
        >
          {t.running ? <Pause /> : <Play />}
        </button>
        <button
          className="primary"
          onClick={() => {
            setTimer({ ...t, elapsed: tick(t), running: 0 });
            open(<Finish />);
          }}
        >
          <Square />
          Finalizar
        </button>
      </div>
    </div>
  );
}
function localTime(d: string) {
  const date = new Date(d);
  return day(date) + "T" + date.toTimeString().slice(0, 5);
}
async function imageData(f: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 10000000)
    throw Error("Use uma imagem PNG, JPG ou WebP de até 10 MB.");
  const img = await createImageBitmap(f);
  const ratio = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * ratio;
  c.height = img.height * ratio;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c.toDataURL("image/jpeg", 0.82);
}
function MistakeFields({ v, set }: { v: Mistake; set: (m: Mistake) => void }) {
  const { fail } = useApp();
  const [busy, wait] = useState(false);
  const ref = useRef(v);
  ref.current = v;
  return (
    <fieldset className="stack" disabled={busy}>
      <Field label="Pergunta ou descrição do erro">
        <textarea
          rows={2}
          value={v.description}
          required
          onChange={(e) => set({ ...v, description: e.target.value })}
        />
      </Field>
      <Field label="Correção">
        <textarea
          rows={2}
          value={v.solution}
          onChange={(e) => set({ ...v, solution: e.target.value })}
        />
      </Field>
      <Field label="Motivo do erro e como evitar">
        <input
          value={v.why}
          onChange={(e) => set({ ...v, why: e.target.value })}
        />
      </Field>
      <div className="pair">
        <Field label="Link da questão">
          <input
            type="url"
            pattern="https?://.*"
            placeholder="https://"
            value={v.url}
            onChange={(e) => set({ ...v, url: e.target.value })}
          />
        </Field>
        <Field label={busy ? "Preparando imagem…" : "Imagem (opcional)"}>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              wait(true);
              try {
                const image = await imageData(f);
                set({ ...ref.current, image });
              } catch (e) {
                fail(e);
              } finally {
                wait(false);
              }
            }}
          />
        </Field>
      </div>
      {v.image && (
        <>
          <img className="questionImg" src={v.image} alt="Anexo da questão" />
          <button type="button" onClick={() => set({ ...v, image: undefined })}>
            Retirar imagem
          </button>
        </>
      )}
    </fieldset>
  );
}
export function Finish({
  existing,
  manual,
}: {
  existing?: Session;
  manual?: Draft;
}) {
  const { timer, db, save, close, setTimer, mistakes, fail } = useApp();
  const d = existing || manual || timer!;
  const [s, set] = useState<Session>(
    () =>
      existing || {
        kind: "session",
        id: id("sess"),
        subject: d.subject,
        topic: d.topic,
        mode: d.mode,
        start: manual
          ? new Date(Date.now() - manual.minutes * 60000).toISOString()
          : timer!.start,
        end: now(),
        minutes: manual
          ? manual.minutes
          : Math.max(1, Math.round(tick(timer!) / 60000)),
        questions: 0,
        correct: 0,
        notes: "",
        advance: d.mode === "Ciclo",
        slot: d.slot,
        level: "Média",
      },
  );
  const [done, confirm] = useState(false),
    [extra, add] = useState<Mistake[]>([]),
    [busy, wait] = useState(false);
  const count = mistakes.filter((v) => v.session === s.id).length;
  const incorrect = s.questions - s.correct;
  const t = db[s.topic];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (e.currentTarget.querySelector("fieldset:disabled")) {
      fail(Error("Aguarde a imagem."));
      return;
    }
    if (extra.some((m) => !m.description.trim()) || incorrect < extra.length) {
      fail(Error("Confira as questões e os erros registrados."));
      return;
    }
    const recalc =
      manual ||
      (existing &&
        (existing.minutes !== s.minutes || existing.start !== s.start)) ||
      (timer && !existing && s.start !== timer.start);
    const changed: Entry[] = [
      {
        ...s,
        end: recalc
          ? new Date(Date.parse(s.start) + s.minutes * 60000).toISOString()
          : s.end,
      },
      ...extra,
    ];
    if (t?.kind === "topic" && (done || t.status === "new"))
      changed.push({ ...t, status: done ? "done" : "active" });
    wait(true);
    if (
      await save(
        changed,
        existing ? "Sessão corrigida." : "Sessão salva. Bom estudo!",
      )
    ) {
      if (!manual && !existing) setTimer(null);
      close();
    }
    wait(false);
  }
  return (
    <Dialog
      title={
        existing
          ? "Editar sessão"
          : manual
            ? "Registrar estudo"
            : "Finalizar sessão"
      }
      wide
    >
      <form onSubmit={submit}>
        <p>
          {examName(db, s.subject)}
          {s.topic ? " · " + examName(db, s.topic) : ""}
        </p>
        <div className="pair">
          <Field label="Início da sessão">
            <input
              type="datetime-local"
              value={localTime(s.start)}
              max={localTime(now())}
              required
              onChange={(e) => {
                if (e.target.value)
                  set({ ...s, start: new Date(e.target.value).toISOString() });
              }}
            />
          </Field>
          <Field label="Minutos de estudo">
            <input
              required
              type="number"
              min="1"
              max="1440"
              value={s.minutes || ""}
              onChange={(e) => set({ ...s, minutes: +e.target.value })}
            />
          </Field>
        </div>
        <div className="numbers">
          <Field label="Questões">
            <input
              type="number"
              min="0"
              max="100000"
              placeholder="0"
              value={s.questions || ""}
              onChange={(e) => set({ ...s, questions: +e.target.value })}
            />
          </Field>
          <Field label="Acertos">
            <input
              type="number"
              min="0"
              max={s.questions}
              value={s.correct || ""}
              placeholder="0"
              onChange={(e) => set({ ...s, correct: +e.target.value })}
            />
          </Field>
          <div>
            <small>Erros</small>
            <strong>{incorrect < 0 ? "—" : incorrect}</strong>
          </div>
          <div>
            <small>Acerto</small>
            <strong>
              {incorrect < 0 ? "—" : rate(s.correct, s.questions)}
            </strong>
          </div>
        </div>
        {!!s.legacy && (
          <small>
            Os resultados do backup já estão nos totais do conteúdo. Registre
            apenas questões adicionais.
          </small>
        )}
        {s.questions > 0 && (
          <Field label="Dificuldade das questões">
            <select
              value={s.level || "Média"}
              onChange={(e) => set({ ...s, level: e.target.value })}
            >
              {["Fácil", "Média", "Difícil"].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Anotações (opcional)">
          <textarea
            rows={2}
            value={s.notes}
            onChange={(e) => set({ ...s, notes: e.target.value })}
          />
        </Field>
        {t?.kind === "topic" && t.status !== "done" && (
          <label className="check">
            <input
              type="checkbox"
              checked={done}
              onChange={(e) => confirm(e.target.checked)}
            />
            Concluí este conteúdo
          </label>
        )}
        {count > incorrect && (
          <small>
            Há mais itens no caderno do que erros nesta correção. Os itens serão
            preservados para conferência.
          </small>
        )}
        {extra.map((v, i) => (
          <div className="soft stack" key={v.id}>
            <div className="spread">
              <b>Erro {i + 1} · Revisão amanhã</b>
              <button
                type="button"
                aria-label="Retirar erro"
                className="ico"
                onClick={() => add(extra.filter((m) => m.id !== v.id))}
              >
                <Trash2 />
              </button>
            </div>
            <MistakeFields
              v={v}
              set={(x) => add((old) => old.map((m) => (m.id === v.id ? x : m)))}
            />
          </div>
        ))}
        {incorrect > extra.length + count && (
          <button
            type="button"
            className="text"
            onClick={() =>
              add([...extra, newMistake(s.subject, s.topic, s.id)])
            }
          >
            <Plus />
            Adicionar ao caderno de erros
          </button>
        )}
        <div className="spread">
          {!manual && !existing && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Descartar a sessão em andamento?")) {
                  setTimer(null);
                  close();
                }
              }}
              className="quiet"
            >
              Descartar sessão
            </button>
          )}
          <button
            className="primary"
            disabled={busy || incorrect < extra.length}
          >
            <Check />
            Salvar sessão
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function MistakeForm({ value }: { value?: Mistake }) {
  const { subjects, save, close, attempts } = useApp();
  const [v, set] = useState(value || newMistake(subjects[0]?.id || "", ""));
  const [due, change] = useState(schedule(v, attempts).due);
  return (
    <Dialog title={value ? "Editar erro" : "Novo erro"} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            e.currentTarget.querySelector("fieldset:disabled") ||
            !v.description.trim()
          )
            return;
          if (await save([{ ...v, round: schedule(v, attempts).round, due }]))
            close();
        }}
      >
        <Toc
          s={v.subject}
          t={v.topic}
          lock={!!v.session}
          onChange={(s, t) => set({ ...v, subject: s, topic: t })}
        />
        <MistakeFields v={v} set={set} />
        <Field label="Próxima revisão">
          <input
            type="date"
            required
            value={due}
            onChange={(e) => change(e.target.value)}
          />
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={v.closed}
            onChange={(e) => set({ ...v, closed: e.target.checked })}
          />
          Erro superado
        </label>
        <button className="primary">Salvar no caderno</button>
      </form>
    </Dialog>
  );
}
export function Review({ item }: { item: Mistake }) {
  const { db, attempts, open, close, save } = useApp();
  const [show, reveal] = useState(false),
    [busy, wait] = useState(false);
  const m = (db[item.id] as Mistake) || item;
  const sched = schedule(m, attempts);
  const [round] = useState(sched.round);
  async function grade(g: Grade) {
    const v: Attempt = {
      kind: "attempt",
      id: id("try"),
      item: m.id,
      at: now(),
      grade: g,
      round,
    };
    const next = schedule(m, [...attempts, v]);
    wait(true);
    if (await save([v], "Próxima revisão em " + short(next.due) + ".")) close();
    wait(false);
  }
  return (
    <Dialog title="Revisar erro">
      <div className="stack">
        <small>
          {examName(db, m.topic || m.subject)} · {short(sched.due)}
        </small>
        <h3 className="pre">{m.description}</h3>
        {m.image && <img className="questionImg" src={m.image} alt="Questão" />}
        {/^https?:\/\//i.test(m.url) && (
          <a href={m.url} rel="noreferrer" target="_blank">
            Abrir questão original
          </a>
        )}
        {!show ? (
          <button className="primary" onClick={() => reveal(true)}>
            Ver correção
          </button>
        ) : (
          <>
            <div className="soft stack">
              <b>Correção</b>
              <p className="pre">
                {m.solution || "Confira sua resposta na questão original."}
              </p>
              {m.why && <p className="pre">{m.why}</p>}
            </div>
            <h3>Como foi lembrar?</h3>
            <div className="grades">
              {labels.slice(1).map((label, i) => (
                <button
                  disabled={busy}
                  className="secondary"
                  key={label}
                  onClick={() => grade((i + 1) as Grade)}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="spread">
          <button
            className="text"
            onClick={() => open(<MistakeForm value={m} />)}
          >
            <Pencil />
            Editar ou reagendar
          </button>
          <button
            className="text"
            onClick={async () => {
              if (await save([{ ...m, closed: !m.closed }])) close();
            }}
          >
            {m.closed ? "Reabrir" : "Marcar como superado"}
          </button>
        </div>
        <details>
          <summary>
            Histórico ·{" "}
            {sched.rows.length + (m.legacy?.reviewHistory?.length || 0)}
          </summary>
          {sched.rows.map((r) => (
            <p key={r.id}>
              {short(r.at)} · {labels[r.grade]}{" "}
              {sched.winners.includes(r) ? "" : "· Prática extra"}
            </p>
          ))}
          {m.legacy?.reviewHistory?.map((r: any) => (
            <p key={r.id}>
              {short(r.timestamp)} · Revisão importada · {r.newPriority}
            </p>
          ))}
        </details>
      </div>
    </Dialog>
  );
}
export function Notebook() {
  const { db, mistakes, attempts, open, subjects } = useApp();
  const [tab, set] = useState("Hoje"),
    [filter, choose] = useState("");
  const rows = mistakes
    .map((m) => ({ m, due: schedule(m, attempts).due }))
    .filter(
      ({ m, due }) =>
        (!filter || m.subject === filter) &&
        (tab === "Superados"
          ? m.closed
          : !m.closed && (tab === "Hoje" ? due <= day() : due > day())),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      <Header title="Caderno de erros" subtitle="Reveja uma questão por vez.">
        <button
          className="primary"
          disabled={!subjects.length}
          onClick={() => open(<MistakeForm />)}
        >
          <Plus />
          Novo erro
        </button>
      </Header>
      <div className="spread filters">
        <div className="tabs">
          {["Hoje", "Próximos", "Superados"].map((k) => (
            <button
              className={tab === k ? "on" : ""}
              key={k}
              onClick={() => set(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <select
          aria-label="Filtrar disciplina"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Todas as disciplinas</option>
          {subjects.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <section className="paper">
        {!rows.length && (
          <Empty>
            {tab === "Hoje"
              ? "Revisões em dia. Aproveite para seguir seu plano."
              : "Nenhum item nesta seleção."}
          </Empty>
        )}
        {rows.map(({ m, due }) => (
          <button
            key={m.id}
            className="row full record"
            onClick={() => open(<Review item={m} />)}
          >
            <span className="badge">
              <BookOpen />
            </span>
            <span>
              <b>{m.description}</b>
              <small>{examName(db, m.topic || m.subject)}</small>
            </span>
            <small>
              {m.closed ? "Superado" : due === day() ? "Hoje" : short(due)}
            </small>
            <ChevronRight />
          </button>
        ))}
      </section>
    </>
  );
}
