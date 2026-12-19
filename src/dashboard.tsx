import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Plus,
  RotateCcw,
  Settings2,
} from "lucide-react";
import { useState } from "react";
import { Bar, Dialog, Empty, Field, Header, examName, useApp } from "./context";
import cora from "./cora.svg";
import {
  type Draft,
  dateOf,
  day,
  dayOf,
  duration,
  insight,
  plus,
  rate,
  schedule,
  short,
  stats,
  sum,
  weakTopic,
} from "./model";
import { nextDraft } from "./plan";
import { Finish, Review, StartForm } from "./session";
export function Today() {
  const a = useApp(),
    {
      x,
      subjects,
      sessions,
      topics,
      mistakes,
      slots,
      attempts,
      db,
      open,
      go,
      save,
      timer,
      account,
    } = a;
  const today = day(),
    current = new Date();
  const studied = sessions.filter((s) => dayOf(s.start) === today);
  const used = sum(studied, (s) => s.minutes),
    available = Math.max(0, x.budget - used);
  const due = mistakes
    .filter((e) => !e.closed && schedule(e, attempts).due <= today)
    .sort((a, b) =>
      schedule(a, attempts).due.localeCompare(schedule(b, attempts).due),
    );
  const pending = topics.filter((t) => t.due && t.due <= today);
  const overall = stats(topics, sessions);
  const suggest = insight(sessions, subjects);
  const [hide, setHide] = useState(false),
    [reverse, setReverse] = useState(false);
  const infoKey = "advice-" + account + x.id + suggest?.key;
  const draft = nextDraft(a);
  const tasks: {
    title: string;
    subtitle: string;
    min: number;
    action: () => void;
    review?: boolean;
  }[] = [];
  const study = (v: Draft, subtitle: string) =>
    tasks.push({
      title: examName(db, v.topic || v.subject),
      subtitle,
      min: v.minutes,
      action: () => open(<StartForm draft={v} />),
    });
  const priority = weakTopic(topics, sessions);
  const batch = due.slice(
    0,
    Math.max(1, Math.min(4, Math.floor(available / 5))),
  );
  if (batch.length)
    tasks.push({
      title: batch.every((m) => m.subject === batch[0].subject)
        ? examName(db, batch[0].subject)
        : "Caderno de erros",
      subtitle:
        batch.length === 1
          ? "Revisar 1 erro"
          : "Revisar " + batch.length + " erros do caderno",
      min: batch.length * 5,
      review: true,
      action: () => open(<Review item={batch[0]} />),
    });
  const left = available - (tasks[0]?.min || 0);
  if (x.mode === "Cronograma") {
    for (const s of slots.filter(
      (s) =>
        s.day === current.getDay() && !studied.some((t) => t.slot === s.id),
    ))
      study(
        {
          mode: "Cronograma",
          subject: s.subject,
          topic: s.topic,
          minutes: s.minutes,
          slot: s.id,
        },
        s.time + " · Cronograma",
      );
  } else if (draft && left > 0)
    study(
      { ...draft, minutes: Math.min(left, draft.minutes) },
      draft.mode + " · " + examName(db, draft.subject),
    );
  else if (x.mode === "Livre" && subjects.length && left > 0)
    tasks.push({
      title: "Estudo livre",
      subtitle: "Escolha uma disciplina",
      action: () =>
        open(
          <StartForm
            draft={{
              mode: "Livre",
              subject: subjects[0].id,
              topic: "",
              minutes: Math.min(left, x.minutes),
            }}
          />,
        ),
      min: Math.min(left, x.minutes),
    });
  for (const t of pending)
    tasks.push({
      title: t.name,
      subtitle: "Revisão de conteúdo",
      min: 10,
      review: true,
      action: () =>
        open(
          <Dialog title="Rever conteúdo">
            <div className="stack">
              <h3>{t.name}</h3>
              <p className="pre">{t.notes || examName(db, t.subject)}</p>
              <button
                className="primary"
                onClick={async () => {
                  if (await save([{ ...t, due: undefined }])) a.close();
                }}
              >
                Marcar como revisto
              </button>
              <button
                className="secondary"
                onClick={() =>
                  open(
                    <StartForm
                      draft={{
                        mode: "Livre",
                        subject: t.subject,
                        topic: t.id,
                        minutes: 10,
                      }}
                    />,
                  )
                }
              >
                Estudar com cronômetro
              </button>
            </div>
          </Dialog>,
        ),
    });
  if (reverse) tasks.reverse();
  const total = sum(tasks, (t) => t.min);
  const hint = !available
    ? "Você já alcançou o tempo planejado. Uma pausa também faz parte do estudo."
    : tasks[0]?.review
      ? "Comece pela revisão que vence hoje. Assim você retoma o assunto antes de avançar."
      : tasks[0]
        ? x.mode === "Trilha"
          ? "Retome o primeiro tópico que falta concluir na sua trilha."
          : x.mode === "Ciclo"
            ? "Vamos retomar o ciclo no próximo bloco. O restante fica salvo para depois."
            : x.mode === "Cronograma"
              ? "O primeiro horário disponível está no seu cronograma. Você pode ajustar o plano."
              : "Escolha um assunto para hoje e comece no seu ritmo."
        : "Você está em dia. Quando quiser, escolha o próximo passo no plano.";
  return (
    <>
      <Header
        title="Hoje"
        subtitle={current
          .toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })
          .replace(/^./, (c) => c.toUpperCase())}
      >
        <button
          className="secondary"
          onClick={() => open(<StartForm />)}
          disabled={!subjects.length || !!timer}
        >
          <Plus />
          Estudo livre
        </button>
      </Header>
      <div className="columns">
        <div className="stack">
          <section className="paper agenda">
            <div className="spread">
              <h2>Plano do dia</h2>
              <small>{total ? duration(total) + " no total" : x.mode}</small>
            </div>
            {tasks.map((v, i) => {
              const Icon = v.review
                ? RotateCcw
                : v.subtitle.includes("Cronograma")
                  ? CalendarDays
                  : BookOpen;
              return (
                <div className="task" key={i}>
                  <span className={"badge " + ["", "lilac", "sand"][i % 3]}>
                    <Icon />
                  </span>
                  <div>
                    <b>{v.title}</b>
                    <small>
                      {v.subtitle} · {duration(v.min)}
                    </small>
                  </div>
                  <button
                    aria-label={"Começar " + v.title}
                    disabled={!v.review && !!timer}
                    className={i ? "ico" : "primary"}
                    onClick={v.action}
                  >
                    {!i && "Começar"}
                    <ArrowRight />
                  </button>
                </div>
              );
            })}
            {!tasks.length && (
              <Empty>
                {subjects.length
                  ? "Nenhuma atividade pendente para hoje."
                  : "Adicione uma disciplina ao plano para começar."}
              </Empty>
            )}
            <div className="spread footer">
              <button className="text" onClick={() => go("Plano")}>
                <Settings2 /> Ajustar plano
              </button>
              {tasks.length > 1 && (
                <button className="quiet" onClick={() => setReverse(!reverse)}>
                  <ArrowUpDown /> Inverter ordem
                </button>
              )}
            </div>
          </section>
          {!!studied.length && (
            <section className="paper">
              <div className="spread">
                <h3>Estudo de hoje</h3>
                <small>
                  {duration(used)} de {duration(x.budget)}
                </small>
              </div>
              {studied.map((s) => (
                <button
                  className="row full"
                  key={s.id}
                  onClick={() => open(<Finish existing={s} />)}
                >
                  <Check />
                  <span>{examName(db, s.topic || s.subject)}</span>
                  <small>{duration(s.minutes)}</small>
                  <ChevronRight />
                </button>
              ))}
            </section>
          )}
        </div>
        <aside className="stack">
          <div className="hint">
            <div className="portrait">
              <img src={cora} alt="Cora" />
            </div>
            <div>
              <b>Sugestão da Cora</b>
              <p>{hint}</p>
            </div>
          </div>
          <section className="paper coverage">
            <h2>Progresso no edital</h2>
            <strong>{overall.coverage}</strong>
            <Bar done={overall.done} total={overall.total} />
            <small>
              {overall.total
                ? overall.done + " de " + overall.total + " tópicos concluídos"
                : "Sem tópicos cadastrados"}
            </small>
            <button className="text" onClick={() => go("Progresso")}>
              Ver detalhes <ArrowRight />
            </button>
          </section>
          {suggest && !hide && !localStorage.getItem(infoKey) && (
            <section className="paper stack">
              <h3>Um horário para testar</h3>
              <p>
                Em {examName(db, suggest.topic)}, com dificuldade semelhante,
                seu acerto foi de {rate(suggest.high.c, suggest.high.q)} de{" "}
                {suggest.high.label} e {rate(suggest.low.c, suggest.low.q)} de{" "}
                {suggest.low.label}. Que tal experimentar outro horário?
              </p>
              <button className="text" onClick={() => go("Plano")}>
                Abrir plano
              </button>
              <button
                onClick={() => {
                  localStorage.setItem(infoKey, "1");
                  setHide(true);
                }}
              >
                Manter rotina
              </button>
            </section>
          )}
          {!suggest &&
            priority &&
            !due.length &&
            available > 0 &&
            !hide &&
            localStorage.getItem(
              "later-" + account + x.id + priority.topic.id,
            ) !== today && (
              <section className="paper stack">
                <h3>Retomar {priority.topic.name}</h3>
                <p>
                  Você acertou {priority.c} de {priority.q} questões em{" "}
                  {priority.days} dias no último mês. Que tal praticar mais um
                  pouco?
                </p>
                <div className="spread">
                  <button
                    disabled={!!timer}
                    className="text"
                    onClick={() =>
                      open(
                        <StartForm
                          draft={{
                            mode: "Livre",
                            subject: priority.topic.subject,
                            topic: priority.topic.id,
                            minutes: Math.min(available, 15),
                          }}
                        />,
                      )
                    }
                  >
                    Praticar por {Math.min(available, 15)} min
                  </button>
                  <button
                    className="quiet"
                    onClick={() => {
                      localStorage.setItem(
                        "later-" + account + x.id + priority.topic.id,
                        today,
                      );
                      setHide(true);
                    }}
                  >
                    Outro dia
                  </button>
                </div>
              </section>
            )}
          <button className="text" onClick={() => go("Caderno")}>
            Caderno de erros <ChevronRight />
          </button>
        </aside>
      </div>
    </>
  );
}
const periods = [
  "Semana",
  "Mês",
  "Semestre",
  "Ano",
  "Personalizado",
  "Todo o histórico",
];
const fmt = (d: Date) =>
  d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
function Heatmap({
  from,
  to,
  minutes,
}: {
  from: string;
  to: string;
  minutes: Map<string, number>;
}) {
  const [selected, pick] = useState("");
  const first = dateOf(from),
    last = dateOf(to);
  const start = plus(first, -((first.getDay() + 6) % 7));
  const length = Math.ceil((Math.round((+last - +start) / 86400000) + 1) / 7);
  const weeks = Array.from(
    { length: Math.min(54, Math.max(0, length)) },
    (_, i) => Array.from({ length: 7 }, (_, k) => day(plus(start, 7 * i + k))),
  );
  return (
    <div className="heatWrap">
      {length > 54 && <small>Mapa das últimas 52 semanas do intervalo</small>}
      {length > 54 ? (
        <Heatmap from={day(plus(last, -363))} to={to} minutes={minutes} />
      ) : (
        <>
          <div
            className={"heat " + (length < 8 ? "few" : "")}
            style={
              {
                "--weeks": Math.ceil(length / Math.ceil(length / 27)),
                "--small": Math.ceil(length / Math.ceil(length / 14)),
              } as React.CSSProperties
            }
          >
            {weeks.map((w, i) => (
              <div key={w[0]} className="week">
                <span>
                  {!i || dateOf(w[0]).getDate() <= 7 ? fmt(dateOf(w[0])) : ""}
                </span>
                {w.map((d) => {
                  const m = minutes.get(d) || 0,
                    skip = d < from || d > to;
                  return (
                    <button
                      key={d}
                      disabled={skip}
                      aria-label={short(d) + ", " + duration(m)}
                      className={
                        "heatCell c" +
                        (skip
                          ? "x"
                          : !m
                            ? "0"
                            : m <= 30
                              ? "1"
                              : m <= 60
                                ? "2"
                                : m < 90
                                  ? "3"
                                  : "4") +
                        (d === selected ? " picked" : "")
                      }
                      onClick={() => pick(d)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="spread">
            <small aria-live="polite">
              {selected && selected >= from && selected <= to
                ? short(selected) + " · " + duration(minutes.get(selected) || 0)
                : "Toque em um dia para ver o tempo"}
            </small>
            <span className="key">
              0 min <i />
              <i className="c1" />
              <i className="c2" />
              <i className="c3" />
              <i className="c4" /> 90+ min
            </span>
          </div>
        </>
      )}
    </div>
  );
}
export function Progress() {
  const { subjects, topics, sessions, open, db } = useApp();
  const [s, choose] = useState(""),
    [t, pick] = useState(""),
    [period, change] = useState(5),
    [tab, set] = useState("Atividade");
  const [lo, lower] = useState(day(plus(new Date(), -30))),
    [hi, upper] = useState(day());
  const now = new Date();
  const from = [
    day(plus(now, -6)),
    day(plus(now, -29)),
    day(plus(now, -181)),
    day(plus(now, -364)),
    lo,
    sessions.length ? dayOf(sessions.at(-1)!.start) : day(plus(now, -181)),
  ][period];
  const to = period === 4 ? hi : day();
  const valid = !!from && !!to && from <= to;
  const ts = topics.filter(
    (v) => (!s || v.subject === s) && (!t || v.id === t),
  );
  const ss = sessions.filter(
    (v) =>
      (!s || v.subject === s) &&
      (!t || v.topic === t) &&
      dayOf(v.start) >= from &&
      dayOf(v.start) <= to,
  );
  const n = stats(ts, ss, period === 5);
  const daily = new Map<string, number>();
  for (const row of ss) {
    const k = dayOf(row.start);
    daily.set(k, (daily.get(k) || 0) + row.minutes);
  }
  const rows = s
    ? ts.map((v) => ({
        name: v.name,
        code: v.id,
        res: stats(
          [v],
          ss.filter((z) => z.topic === v.id),
          period === 5,
        ),
      }))
    : subjects.map((v) => ({
        name: v.name,
        code: v.id,
        res: stats(
          ts.filter((z) => z.subject === v.id),
          ss.filter((z) => z.subject === v.id),
          period === 5,
        ),
      }));
  const other = ss.filter((v) => !v.topic);
  if (s && !t && other.length)
    rows.push({ name: "Geral da disciplina", code: "", res: stats([], other) });
  return (
    <>
      <Header title="Progresso">
        <div className="line wrap filters">
          <select
            aria-label="Disciplina"
            value={s}
            onChange={(e) => {
              choose(e.target.value);
              pick("");
            }}
          >
            <option value="">Todas as disciplinas</option>
            {subjects.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          {s && (
            <select
              aria-label="Conteúdo"
              value={t}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Todos os conteúdos</option>
              {topics
                .filter((v) => v.subject === s)
                .map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.name}
                  </option>
                ))}
            </select>
          )}
        </div>
      </Header>
      <div className="cover spread">
        <b>
          {t
            ? "Conclusão do tópico"
            : s
              ? "Cobertura da disciplina"
              : "Cobertura do edital"}
        </b>
        <Bar done={n.done} total={n.total} />
        <strong>{n.coverage}</strong>
        <small>
          {n.done} de {n.total} tópicos concluídos
        </small>
      </div>
      <div className="spread filters">
        <div className="tabs">
          {["Atividade", "Questões"].map((v) => (
            <button
              key={v}
              className={tab === v ? "on" : ""}
              aria-pressed={tab === v}
              onClick={() => set(v)}
            >
              {v}
            </button>
          ))}
        </div>
        <select
          aria-label="Período"
          value={period}
          onChange={(e) => change(+e.target.value)}
        >
          {periods.map((v, i) => (
            <option key={i} value={i}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {period === 4 && (
        <div className="pair">
          <Field label="De">
            <input
              type="date"
              value={lo}
              onChange={(e) => lower(e.target.value)}
            />
          </Field>
          <Field label="Até">
            <input
              type="date"
              value={hi}
              onChange={(e) => upper(e.target.value)}
            />
          </Field>
        </div>
      )}
      <section className="paper">
        {!valid ? (
          <Empty>Confira o intervalo de datas.</Empty>
        ) : tab === "Atividade" ? (
          <>
            <div className="metric">
              <h2>{duration(n.minutes)} de estudo</h2>
              <small>
                em {daily.size} {daily.size === 1 ? "dia" : "dias"}
              </small>
            </div>
            <Heatmap
              from={
                period === 5 && from > day(plus(now, -181))
                  ? day(plus(now, -181))
                  : from
              }
              to={to}
              minutes={daily}
            />
            <div className="spread footer">
              <small>
                {n.q
                  ? n.accuracy + " de acerto em " + n.q + " questões"
                  : "Sem questões no período"}
              </small>
              <button className="text" onClick={() => set("Questões")}>
                Ver questões <ArrowRight />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="metric">
              <h2>{n.q ? n.accuracy + " de acerto" : "Sem questões"}</h2>
              <small>
                {n.c} acertos · {n.wrong} erros
              </small>
            </div>
            <h3 className="spaced">{s ? "Por conteúdo" : "Por disciplina"}</h3>
            {rows.map(({ name, code, res: r }) => (
              <button
                className="row full statrow"
                key={code}
                disabled={!code || !!t}
                onClick={() => (s ? pick(code) : choose(code))}
              >
                <span>
                  <b>{name}</b>
                  <small>
                    {r.q
                      ? r.c + " acertos · " + r.wrong + " erros"
                      : "Sem questões no período"}
                  </small>
                </span>
                <Bar done={r.c} total={r.q} />
                <strong>{r.accuracy}</strong>
              </button>
            ))}
            {ts.some((v) => v.questions > 0) && (
              <p className="spaced">
                Questões importadas sem data entram apenas em “Todo o
                histórico”.
              </p>
            )}
          </>
        )}
      </section>
      {valid && (
        <details className="paper spaced">
          <summary>Histórico · {ss.length} sessões</summary>
          {ss.map((v) => (
            <button
              className="row full"
              key={v.id}
              onClick={() => open(<Finish existing={v} />)}
            >
              <span>
                {examName(db, v.topic || v.subject)}
                <small>
                  {short(v.start)} · {v.mode}
                </small>
              </span>
              {duration(v.minutes)}
              <ChevronRight />
            </button>
          ))}
        </details>
      )}
    </>
  );
}
