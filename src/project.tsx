import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  FileUp,
  Plus,
  Sprout,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { Dialog, errorMsg, Field, useApp } from "./context";
import cora from "./cora.svg";
import { forRole, outline, pdfText, roles, sections } from "./edital";
import {
  freshEntries,
  parseBackup,
  summarize,
  type ImportResult,
} from "./importer";
import {
  duration,
  exam,
  items,
  scope,
  stats,
  subject,
  topic,
  type Entry,
  type Mode,
} from "./model";
import { aiReady, assist, read } from "./storage";
export function Welcome() {
  const { open, showDemo } = useApp();
  return (
    <section className="welcome">
      <div className="intro">
        <div className="welcomeText">
          <span className="brow">
            <Sprout /> Seu espaço de estudos
          </span>
          <h1>
            Um passo
            <br />
            de cada vez.
          </h1>
          <p>
            Organize seu edital, acompanhe seu progresso e deixe a Cora ajudar
            nas revisões.
          </p>
        </div>
        <img src={cora} alt="Cora, a capivara, lendo ao sol" />
      </div>
      <div className="paper paths">
        <h2>Por onde começamos?</h2>
        <button onClick={() => open(<NewProject />)}>
          <span className="badge">
            <BookOpen />
          </span>
          <span>
            <b>Criar meu concurso</b>
            <small>Use um PDF, cole o edital ou comece à mão.</small>
          </span>
          <ChevronRight />
        </button>
        <button onClick={() => open(<ImportDialog />)}>
          <span className="badge lilac">
            <FileUp />
          </span>
          <span>
            <b>Importar meu histórico</b>
            <small>Recupere um backup do TotalControle ou do Passo Leve.</small>
          </span>
          <ChevronRight />
        </button>
        <button onClick={() => showDemo(true)}>
          <span className="badge sand">
            <Sprout />
          </span>
          <span>
            <b>Explorar um exemplo</b>
            <small>Conheça a rotina com dados fictícios.</small>
          </span>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
export function Switcher() {
  const { exams, x, select, open, close, timer, demo, showDemo, go } = useApp();
  return (
    <Dialog title="Meus concursos">
      {exams.map((a) => (
        <button
          className="row full"
          key={a.id}
          disabled={!!timer && a.id !== x?.id}
          onClick={() => {
            select(a.id);
            close();
            go("Hoje");
          }}
        >
          <BookOpen />
          {a.name}
          {a.id === x?.id && <Check />}
        </button>
      ))}
      {timer ? (
        <p>Finalize a sessão para trocar de concurso.</p>
      ) : demo ? (
        <button className="primary" onClick={() => showDemo(false)}>
          Sair do exemplo
        </button>
      ) : (
        <div className="stack">
          <button className="primary" onClick={() => open(<NewProject />)}>
            <Plus />
            Novo concurso
          </button>
          <button className="secondary" onClick={() => open(<ImportDialog />)}>
            <Upload /> Importar histórico
          </button>
        </div>
      )}
    </Dialog>
  );
}
export function ImportDialog({ local = false }: { local?: boolean }) {
  const { db, save, select, go, close, demo, timer } = useApp();
  const [result, set] = useState<ImportResult>(),
    [error, setError] = useState(""),
    [busy, wait] = useState(false);
  async function pick(file?: File) {
    setError("");
    set(undefined);
    try {
      if (local) {
        const src = (await read("local")).db;
        set({
          entries: Object.values(src).filter((v) => v.kind !== "pref"),
          source: "Neste aparelho",
          active: items(src, "exam")[0]?.id,
          excluded: 0,
          warnings: [],
        });
      } else if (file) set(parseBackup(await file.text()));
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "JSON inválido. Selecione uma exportação completa."
          : errorMsg(e),
      );
    }
  }
  const add = result ? freshEntries(db, result.entries) : [],
    summary = summarize(add);
  return (
    <Dialog title={local ? "Copiar para a conta" : "Importar histórico"}>
      {timer || demo ? (
        <p>Finalize a sessão ou saia do exemplo para importar.</p>
      ) : (
        <>
          <p>
            {local
              ? "Os dados locais também continuarão neste aparelho."
              : "Escolha o JSON do TotalControle 2.0.0 ou do Passo Leve. O arquivo original permanece intacto."}
          </p>
          {local ? (
            <button className="secondary" onClick={() => pick()}>
              Conferir dados locais
            </button>
          ) : (
            <Field label="Arquivo de backup">
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </Field>
          )}
          {error && <p role="alert">{error}</p>}
          {result && (
            <div className="stack">
              <h3>{result.source} · Prévia</h3>
              <div className="soft stack">
                <b>
                  {summary.exams} concursos · {summary.subjects} disciplinas ·{" "}
                  {summary.total} conteúdos
                </b>
                <span>
                  {summary.sessions} registros de sessão ({summary.skipped}{" "}
                  {summary.skipped === 1 ? "pulado" : "pulados"}) ·{" "}
                  {duration(summary.minutes)}
                </span>
                <span>
                  {summary.q} questões · {summary.c} acertos · {summary.wrong}{" "}
                  erros
                </span>
                <span>
                  {summary.mistakes} itens no caderno ·{" "}
                  {add.filter((e) => e.kind === "mistake" && e.closed).length}{" "}
                  superados
                </span>
                {items(
                  Object.fromEntries(add.map((e) => [e.id, e])),
                  "exam",
                ).map((a) => {
                  const sc = scope(
                    Object.fromEntries(add.map((e) => [e.id, e])),
                    a.id,
                  );
                  const n = stats(sc.topics, sc.sessions);
                  return (
                    <small key={a.id}>
                      {a.name} · {n.done} de {n.total} conteúdos ·{" "}
                      {duration(n.minutes)} · {n.q} questões
                    </small>
                  );
                })}
              </div>
              <p>
                {result.excluded} registros arquivados ignorados.{" "}
                {result.entries.length - add.length} registros já existentes
                preservados.
              </p>
              {result.source.startsWith("Total") && (
                <small>
                  Os totais antigos entram na visão de todo o histórico.
                  Operações administrativas e cartões de coleção ficam no
                  arquivo de origem.
                </small>
              )}
              {result.warnings.length > 0 && (
                <details>
                  <summary>
                    {result.warnings.length} vínculos a conferir
                  </summary>
                  {result.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </details>
              )}
              <button
                className="primary"
                disabled={busy || !add.length}
                onClick={async () => {
                  wait(true);
                  if (await save(add, "Histórico importado.")) {
                    if (result.active) select(result.active);
                    close();
                    go("Hoje");
                  }
                  wait(false);
                }}
              >
                {add.length
                  ? "Confirmar importação"
                  : "Nada novo para importar"}
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
export function NewProject({ append = false }: { append?: boolean }) {
  const { save, select, go, close, x, account } = useApp();
  const [title, titleSet] = useState(append ? x.name : ""),
    [date, setDate] = useState(""),
    [method, methodSet] = useState("Manual");
  const [txt, put] = useState(""),
    [file, pick] = useState<File>(),
    [pages, range] = useState(""),
    [raw, rawSet] = useState<{ page: number; text: string }[]>([]),
    [role, choose] = useState(""),
    [job, status] = useState(""),
    [err, fail] = useState(""),
    [ocr, recognize] = useState(true);
  const [mode, setMode] = useState<Mode>("Trilha"),
    [budget, change] = useState(90);
  const [excerpt, preview] = useState(""),
    [suggestion, suggest] = useState("");
  const area = useRef<HTMLTextAreaElement>(null),
    position = useRef<[number, number]>([0, 0]);
  const groups = sections(txt);
  const options = roles(raw);
  async function run() {
    if (!file) return;
    fail("");
    status("Abrindo edital…");
    try {
      const data = await pdfText(file, pages, status, ocr);
      rawSet(data);
      choose("");
      put(outline(forRole(data, "")));
      if (data.every((t) => !t.text))
        fail("Sem texto. Ative o reconhecimento ou cole o conteúdo.");
    } catch (e) {
      fail("Não foi possível extrair as páginas. " + errorMsg(e));
    } finally {
      status("");
    }
  }
  return (
    <Dialog wide title={append ? "Adicionar disciplinas" : "Novo concurso"}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (job) return;
          if (!title.trim() || !groups.length) {
            fail("Informe o concurso e pelo menos uma disciplina.");
            return;
          }
          const target = append
            ? x
            : {
                ...exam(title.trim()),
                date,
                mode,
                budget,
                legacy: { cargo: role, arquivo: file?.name, paginas: pages },
              };
          const entries: Entry[] = append ? [] : [target];
          groups.forEach((g, i) => {
            const sub = subject(target.id, g.name, Date.now() + i);
            entries.push(
              sub,
              ...g.topics.map((v, j) => topic(sub.id, v.name, v.group, j)),
            );
          });
          if (await save(entries, "Edital salvo.")) {
            select(target.id);
            close();
            go("Plano");
          }
        }}
      >
        {!append && (
          <div className="pair">
            <Field label="Nome do concurso">
              <input
                required
                placeholder="Ex. Analista de TI"
                value={title}
                onChange={(e) => titleSet(e.target.value)}
              />
            </Field>
            <Field label="Data da prova (opcional)">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          </div>
        )}
        <div className="tabs">
          {["Manual", "Colar texto", "PDF"].map((k) => (
            <button
              type="button"
              className={method === k ? "on" : ""}
              key={k}
              onClick={() => methodSet(k)}
            >
              {k}
            </button>
          ))}
        </div>
        {method === "PDF" && (
          <>
            <div className="pair">
              <Field label="Arquivo PDF">
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    rawSet([]);
                    choose("");
                  }}
                />
              </Field>
              <Field label="Páginas do conteúdo programático">
                <input
                  placeholder="Todas ou 12-16, 20"
                  value={pages}
                  onChange={(e) => range(e.target.value)}
                />
              </Field>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={ocr}
                onChange={(e) => recognize(e.target.checked)}
              />{" "}
              Reconhecer páginas digitalizadas
            </label>
            <button
              type="button"
              className="secondary"
              disabled={!file || !!job}
              onClick={run}
            >
              {job || "Ler no aparelho"}
            </button>
            {raw.length > 0 && (
              <>
                <Field label="Cargo ou especialidade">
                  <select
                    value={role}
                    onChange={(e) => {
                      choose(e.target.value);
                      put(outline(forRole(raw, e.target.value)));
                    }}
                  >
                    <option value="">Todos os trechos selecionados</option>
                    {options.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </Field>
                <small>
                  Confira as matérias comuns e as exceções. Se o cargo não foi
                  identificado, ajuste a prévia. Trocar o cargo refaz o
                  rascunho.
                </small>
                <details>
                  <summary>Ver texto de origem por página</summary>
                  <div className="scroll">
                    {raw.map((v) => (
                      <div key={v.page}>
                        <b>Página {v.page}</b>
                        <p className="pre">{v.text || "Sem texto"}</p>
                      </div>
                    ))}
                  </div>
                </details>
              </>
            )}
          </>
        )}
        <Field
          label={
            method === "Manual"
              ? "Disciplinas e conteúdos"
              : "Prévia editável do edital"
          }
        >
          <textarea
            ref={area}
            rows={7}
            value={txt}
            onChange={(e) => {
              put(e.target.value);
              preview("");
              suggest("");
            }}
            placeholder={
              "# Redes de computadores\nModelo OSI\nTCP/IP\n# Português\nConcordância"
            }
          />
        </Field>
        <small>
          Use # antes da disciplina e ## para agrupar assuntos. Cada outra linha
          vira um tópico. Confira as divisões antes de salvar.
        </small>
        {method === "Colar texto" && (
          <button
            type="button"
            className="secondary"
            onClick={() => put(outline(txt))}
          >
            Organizar texto
          </button>
        )}
        {method !== "Manual" && (
          <details>
            <summary>Ajuda opcional de IA</summary>
            {aiReady && account !== "local" ? (
              <>
                <p>
                  Selecione apenas o trecho ambíguo na prévia. O serviço{" "}
                  {import.meta.env.VITE_AI_PROVIDER} poderá cobrar pelo uso
                  conforme seu plano.
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    const t = area.current!;
                    position.current = [t.selectionStart, t.selectionEnd];
                    const part = txt.slice(...position.current);
                    if (
                      part.length > 6000 ||
                      !part ||
                      part.trim() === txt.trim()
                    ) {
                      fail(
                        "Selecione uma parte do edital com até 6.000 caracteres.",
                      );
                      return;
                    }
                    preview(part);
                    suggest("");
                    fail("");
                  }}
                >
                  Conferir seleção
                </button>
                {excerpt && (
                  <>
                    <p className="soft pre">{excerpt}</p>
                    <button
                      type="button"
                      className="primary"
                      disabled={!!job}
                      onClick={async () => {
                        status("Analisando…");
                        try {
                          suggest(await assist(excerpt));
                        } catch (e) {
                          fail(errorMsg(e));
                        } finally {
                          status("");
                        }
                      }}
                    >
                      Autorizar envio deste trecho
                    </button>
                  </>
                )}
                {suggestion && (
                  <>
                    <p className="pre">{suggestion}</p>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        const [a, b] = position.current;
                        put(txt.slice(0, a) + suggestion + txt.slice(b));
                        preview("");
                        suggest("");
                      }}
                    >
                      Aplicar sugestão
                    </button>
                  </>
                )}
              </>
            ) : (
              <p>
                Disponível com uma conta e um provedor configurado. O
                processamento local continua disponível.
              </p>
            )}
          </details>
        )}
        {!append && (
          <div className="pair">
            <Field label="Como estudar">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
              >
                {["Trilha", "Livre", "Ciclo", "Cronograma"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </Field>
            <Field label="Minutos por dia">
              <input
                type="number"
                min="5"
                max="1440"
                value={budget || ""}
                onChange={(e) => change(+e.target.value)}
                required
              />
            </Field>
          </div>
        )}
        {err && <p role="alert">{err}</p>}
        <div className="spread">
          <small>
            {groups.length} disciplinas ·{" "}
            {groups.flatMap((v) => v.topics).length} tópicos
          </small>
          <button disabled={!!job} className="primary">
            Salvar edital <ArrowRight />
          </button>
        </div>
      </form>
    </Dialog>
  );
}
