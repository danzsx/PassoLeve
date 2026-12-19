import { Leaf, X } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  scope,
  type Attempt,
  type DB,
  type Draft,
  type Entry,
  type Exam,
  type Pref,
  type Timer,
} from "./model";
export type Screen = "Hoje" | "Plano" | "Caderno" | "Progresso";
export type AppCtx = ReturnType<typeof scope> & {
  db: DB;
  x: Exam;
  exams: Exam[];
  attempts: Attempt[];
  account: string;
  demo: boolean;
  notice: string;
  prefs: Pref;
  save: (entries: Entry[], message?: string) => Promise<boolean>;
  select: (id: string) => void;
  open: (node: ReactNode) => void;
  close: () => void;
  fail: (e: unknown) => void;
  say: (msg: string) => void;
  start: (d: Draft) => void;
  timer: Timer | null;
  setTimer: (t: Timer | null) => void;
  go: (screen: Screen) => void;
  screen: Screen;
  showDemo: (active: boolean) => void;
  sync: () => void;
};
export const Context = createContext<AppCtx>(null!);
export const useApp = () => useContext(Context);
export function Dialog({
  title,
  children,
  wide = false,
  back,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
  back?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    { close, notice } = useApp();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        (back || close)();
      }}
    >
      <div className="dialogTitle spread">
        <h2>{title}</h2>
        <button
          aria-label="Fechar"
          type="button"
          className="ico"
          onClick={back || close}
        >
          <X />
        </button>
      </div>
      {children}
      {notice && (
        <div className="inlineNotice" role="status">
          {notice}
        </div>
      )}
    </dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Leaf size={23} />
      {children}
    </div>
  );
}
export function Bar({ done, total }: { done: number; total: number }) {
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label="Progresso"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={total ? Math.round((done * 100) / total) : 0}
    >
      <i style={{ width: (total ? (100 * done) / total : 0) + "%" }} />
    </div>
  );
}
export function Header({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="spread title">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
export function Toc({
  s,
  t,
  onChange,
  lock = false,
}: {
  s: string;
  t: string;
  onChange: (s: string, t: string) => void;
  lock?: boolean;
}) {
  const { subjects, topics } = useApp();
  return (
    <div className="pair">
      <Field label="Disciplina">
        <select
          value={s}
          disabled={lock}
          required
          onChange={(e) => onChange(e.target.value, "")}
        >
          <option value="">Escolher disciplina</option>
          {subjects.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Conteúdo">
        <select
          value={t}
          disabled={lock}
          onChange={(e) => onChange(s, e.target.value)}
        >
          <option value="">Geral da disciplina</option>
          {topics
            .filter((a) => a.subject === s)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      </Field>
    </div>
  );
}
export function examName(db: DB, id: string) {
  const o = db[id];
  return o && "name" in o ? o.name : "Geral da disciplina";
}
export const errorMsg = (e: unknown) =>
  e instanceof Error
    ? e.message
    : typeof e === "object" && e && "message" in e
      ? String(e.message)
      : "Não foi possível salvar. Confira os dados.";
export function tick(t: Timer) {
  return Math.max(0, t.elapsed + (t.running ? Date.now() - t.running : 0));
}
export function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
export function Clock({ timer }: { timer: Timer }) {
  const [, set] = useState(0);
  useEffect(() => {
    const i = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  return <span className="clock">{formatTime(tick(timer))}</span>;
}
