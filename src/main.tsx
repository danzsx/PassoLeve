import {
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  Cloud,
  CloudCheck,
  CloudOff,
  House,
  Leaf,
  LoaderCircle,
  NotebookPen,
  Settings2,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Context, errorMsg, type Screen } from "./context";
import { Progress, Today } from "./dashboard";
import {
  demo,
  items,
  now,
  pref,
  scope,
  type DB,
  type Draft,
  type Entry,
  type Timer,
} from "./model";
import { Plan } from "./plan";
import { Switcher, Welcome } from "./project";
import { notifyLocal } from "./reminders";
import { Notebook, StudyBar } from "./session";
import { Settings } from "./settings";
import {
  cloud,
  listen,
  presence,
  sync as pushPull,
  read,
  uid,
  write,
} from "./storage";
import "./style.css";
const pages = {
  Hoje: Today,
  Plano: Plan,
  Caderno: Notebook,
  Progresso: Progress,
};
const icons = {
  Hoje: House,
  Plano: CalendarDays,
  Caderno: NotebookPen,
  Progresso: ChartNoAxesColumn,
};
function App() {
  const [account] = useState(() => (cloud ? uid() : "local"));
  const [, setDay] = useState(() => new Date().toDateString());
  const [local, setLocal] = useState<DB>({}),
    [trial, setTrial] = useState<DB | null>(null),
    [ready, loaded] = useState(false);
  const [active, activate] = useState(
    localStorage.getItem("pl-active-" + account) || "",
  );
  const [screen, goTo] = useState<Screen>("Hoje"),
    [modal, dialog] = useState<ReactNode>(null),
    [notice, message] = useState("");
  const [timer, current] = useState<Timer | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("pl-timer-" + account) || "null");
    } catch {
      return null;
    }
  });
  const [dirty, pending] = useState(0),
    [syncing, busy] = useState(false),
    [syncError, setProblem] = useState(""),
    [online, net] = useState(navigator.onLine);
  const [fatal, bad] = useState("");
  const running = useRef(false),
    notifyTimeout = useRef(0),
    syncTimeout = useRef(0),
    modalKey = useRef(0);
  const db = trial || local,
    exams = items(db, "exam"),
    x = exams.find((v) => v.id === active) || exams[0];
  const prefs = items(db, "pref")[0] || pref();
  function say(msg: string) {
    message(msg);
    clearTimeout(notifyTimeout.current);
    notifyTimeout.current = window.setTimeout(() => message(""), 5500);
  }
  const fail = (e: unknown) => say(errorMsg(e));
  function open(node: ReactNode) {
    modalKey.current++;
    dialog(node);
  }
  function close() {
    dialog(null);
  }
  function go(s: Screen) {
    goTo(s);
    window.scrollTo({ top: 0 });
  }
  function select(id: string) {
    activate(id);
    if (!trial) localStorage.setItem("pl-active-" + account, id);
  }
  async function refresh() {
    const r = await read(account);
    setLocal(r.db);
    pending(r.dirty);
    loaded(true);
  }
  async function sync() {
    if (!cloud || account === "local" || running.current || !navigator.onLine)
      return;
    running.current = true;
    busy(true);
    try {
      await pushPull(account);
      setProblem("");
      await refresh();
    } catch (e) {
      setProblem(errorMsg(e));
    } finally {
      busy(false);
      running.current = false;
    }
  }
  useEffect(() => {
    const reload = () => refresh().catch((e) => bad(errorMsg(e)));
    reload().then(sync);
    const stop = listen(reload);
    const resume = () => {
      net(navigator.onLine);
      if (document.visibilityState === "visible") sync();
    };
    const interval = setInterval(resume, 60000);
    const auth = cloud?.auth.onAuthStateChange((event, session) => {
      if (session && session.user.id !== account) {
        localStorage.setItem("pl-account", session.user.id);
        location.reload();
      }
      if (event === "SIGNED_OUT" && account !== "local") {
        localStorage.removeItem("pl-account");
        location.reload();
      }
    });
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(interval);
      stop();
      auth?.data.subscription.unsubscribe();
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  useEffect(() => {
    let last = Date.now();
    const interaction = () => {
      last = Date.now();
    };
    const ping = () => {
      presence(
        account,
        document.visibilityState === "visible" &&
          document.hasFocus() &&
          (!!timer?.running || Date.now() - last < 120000),
      ).catch(() => {});
    };
    const iv = setInterval(ping, 45000);
    document.addEventListener("pointerdown", interaction);
    document.addEventListener("keydown", interaction);
    document.addEventListener("visibilitychange", ping);
    window.addEventListener("focus", ping);
    window.addEventListener("blur", ping);
    ping();
    return () => {
      clearInterval(iv);
      document.removeEventListener("pointerdown", interaction);
      document.removeEventListener("keydown", interaction);
      document.removeEventListener("visibilitychange", ping);
      window.removeEventListener("focus", ping);
      window.removeEventListener("blur", ping);
    };
  }, [timer?.running, account]);
  useEffect(() => {
    const check = () => {
      setDay(new Date().toDateString());
      if (account === "local" && !trial)
        notifyLocal(local, prefs).catch(() => {});
    };
    check();
    const timerId = window.setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timerId);
      document.removeEventListener("visibilitychange", check);
    };
  }, [account, local, trial]);
  async function save(rows: Entry[], msg?: string) {
    try {
      if (trial)
        setTrial((old) => ({
          ...old,
          ...Object.fromEntries(rows.map((v) => [v.id, v])),
        }));
      else {
        await write(account, rows);
        await refresh();
        clearTimeout(syncTimeout.current);
        syncTimeout.current = window.setTimeout(sync, 350);
      }
      if (msg) say(msg);
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }
  function setTimer(t: Timer | null) {
    try {
      if (!trial) {
        if (t) localStorage.setItem("pl-timer-" + account, JSON.stringify(t));
        else localStorage.removeItem("pl-timer-" + account);
      }
      current(t);
    } catch {
      say("Sem espaço para gravar a sessão.");
    }
  }
  async function start(d: Draft) {
    if (timer) return;
    const t = db[d.topic];
    if (
      t?.kind === "topic" &&
      t.status === "new" &&
      !(await save([{ ...t, status: "active" }]))
    )
      return;
    setTimer({ ...d, start: now(), elapsed: 0, running: Date.now() });
    close();
  }
  function showDemo(active: boolean) {
    close();
    go("Hoje");
    current(null);
    if (active) {
      const { entries, active: x } = demo();
      setTrial(Object.fromEntries(entries.map((v) => [v.id, v])));
      activate(x);
    } else {
      setTrial(null);
      activate(localStorage.getItem("pl-active-" + account) || "");
    }
  }
  if (fatal)
    return (
      <div className="empty">
        Não foi possível abrir o armazenamento local. {fatal}
      </div>
    );
  if (!ready) return <div className="empty">Abrindo Passo Leve…</div>;
  const Page = pages[screen],
    Sync = syncing
      ? LoaderCircle
      : account === "local"
        ? Leaf
        : !online || syncError
          ? CloudOff
          : dirty
            ? Cloud
            : CloudCheck;
  const state = trial
    ? "Exemplo"
    : account === "local"
      ? "Neste aparelho"
      : syncing
        ? "Sincronizando"
        : !online
          ? "Offline"
          : syncError
            ? "Revisar sincronização"
            : dirty
              ? "Salvo neste aparelho"
              : "Sincronizado";
  return (
    <Context.Provider
      value={{
        db,
        x,
        account,
        demo: !!trial,
        prefs,
        exams,
        notice,
        ...scope(db, x?.id || ""),
        attempts: items(db, "attempt"),
        go,
        screen,
        save,
        say,
        fail,
        open,
        close,
        select,
        timer,
        setTimer,
        start,
        showDemo,
        sync,
      }}
    >
      <header className="topbar">
        <div className="shell topInner">
          <button className="brand" onClick={() => go("Hoje")}>
            <svg width="32" height="32" viewBox="0 0 36 36" aria-hidden="true">
              <path
                d="M3 9q15 0 15 14Q1 23 3 9m16 9Q19 1 34 3q0 15-15 15M7 29q9-9 22-6-6 12-22 6"
                fill="currentColor"
              />
            </svg>
            Passo Leve
          </button>
          {x && (
            <nav>
              {(Object.keys(pages) as Screen[]).map((p) => {
                const Icon = icons[p];
                return (
                  <button
                    key={p}
                    aria-current={screen === p ? "page" : undefined}
                    onClick={() => go(p)}
                  >
                    <Icon />
                    {p}
                  </button>
                );
              })}
            </nav>
          )}
          <div className="line">
            {x && (
              <button className="switch" onClick={() => open(<Switcher />)}>
                <span>{x.name}</span>
                <ChevronDown />
              </button>
            )}
            <button
              className="ico"
              aria-label="Configurações"
              onClick={() => open(<Settings />)}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {trial && (
          <div className="example spread">
            Exemplo com dados fictícios
            <button className="text" onClick={() => showDemo(false)}>
              Sair do exemplo
            </button>
          </div>
        )}
        {timer && <StudyBar />}
        {x ? <Page key={x.id + screen} /> : <Welcome />}
        <footer>
          <button className="quiet" onClick={() => open(<Settings />)}>
            <Sync />
            {state}
          </button>
          {syncError && <small>{syncError}</small>}
        </footer>
      </main>
      {modal && <div key={modalKey.current}>{modal}</div>}
      {!modal && notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Modo offline indisponível neste navegador."));
