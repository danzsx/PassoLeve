import { Bell, Download, LogOut, RefreshCcw, Upload } from "lucide-react";
import { useState } from "react";
import { Dialog, Field, useApp } from "./context";
import { ImportDialog } from "./project";
import { canNotify, enableLocal } from "./reminders";
import { authorizePush, cloud, disablePush, exportDB, vapid } from "./storage";
export function Settings() {
  const {
    prefs,
    open,
    account,
    demo,
    showDemo,
    save,
    say,
    db,
    x,
    timer,
    fail,
    sync,
    close,
  } = useApp();
  const [settings, set] = useState(prefs),
    [busy, wait] = useState(false),
    [email, change] = useState(""),
    [pass, password] = useState(""),
    [register, reg] = useState(false);
  const connected = account !== "local";
  async function action(fn: () => Promise<void>) {
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      wait(false);
    }
  }
  if (demo)
    return (
      <Dialog title="Modo de exemplo">
        <p>O exemplo é temporário. Suas alterações desaparecem ao sair.</p>
        <button className="primary" onClick={() => showDemo(false)}>
          Sair do exemplo
        </button>
      </Dialog>
    );
  return (
    <Dialog title="Configurações">
      <div className="stack">
        <h3>Dados e backup</h3>
        <div className="line wrap">
          <button
            className="secondary"
            disabled={!!timer}
            onClick={() => open(<ImportDialog />)}
          >
            <Upload />
            Importar JSON
          </button>
          {x && (
            <button className="secondary" onClick={() => exportDB(db, x.id)}>
              <Download />
              Exportar JSON
            </button>
          )}
        </div>
        <small>
          O backup contém o histórico e as imagens dos concursos. Guarde-o em
          local privado.
        </small>
        <hr />
        <h3>Conta e sincronização</h3>
        {!connected ? (
          <>
            <p>
              Os estudos estão salvos neste navegador. Exporte uma cópia antes
              de apagar os dados do site.
            </p>
            {!cloud ? (
              <small>
                Esta instalação está em modo local. Configure o Supabase para
                entrar na conta e sincronizar dispositivos.
              </small>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  action(async () => {
                    const auth = register
                      ? await cloud!.auth.signUp({ email, password: pass })
                      : await cloud!.auth.signInWithPassword({
                          email,
                          password: pass,
                        });
                    if (auth.error) throw auth.error;
                    if (!auth.data.session)
                      say("Confira seu e-mail para confirmar a conta.");
                  });
                }}
              >
                <Field label="E-mail">
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => change(e.target.value)}
                  />
                </Field>
                <Field label="Senha">
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    value={pass}
                    onChange={(e) => password(e.target.value)}
                  />
                </Field>
                <div className="spread">
                  <button className="primary" disabled={busy || !!timer}>
                    {register ? "Criar conta" : "Entrar"}
                  </button>
                  <button type="button" onClick={() => reg(!register)}>
                    {register ? "Já tenho conta" : "Criar conta"}
                  </button>
                </div>
                <small>
                  Após entrar, use “Copiar dados locais” para enviar o histórico
                  deste aparelho à sua conta.
                </small>
              </form>
            )}
          </>
        ) : (
          <>
            <div className="line wrap">
              <button className="secondary" onClick={sync}>
                <RefreshCcw />
                Sincronizar
              </button>
              <button
                className="secondary"
                onClick={() => open(<ImportDialog local />)}
              >
                Copiar dados locais
              </button>
            </div>
            <button
              className="text"
              disabled={busy || !!timer}
              onClick={() =>
                action(async () => {
                  if (!navigator.onLine)
                    throw Error("Reconecte para sair da conta.");
                  await disablePush(account);
                  const { error } = await cloud!.auth.signOut({
                    scope: "local",
                  });
                  if (error) throw error;
                  close();
                })
              }
            >
              <LogOut />
              Sair neste aparelho
            </button>
          </>
        )}
        <hr />
        <h3>Notificações da Cora</h3>
        <p>
          Resumo diário e revisões pendentes. Aos domingos, o relatório entra no
          resumo. Até dois avisos por dia, no dispositivo em uso.
        </p>
        <div className="pair">
          <Field label="Resumo diário">
            <input
              type="time"
              value={settings.morning}
              onChange={(e) => set({ ...settings, morning: e.target.value })}
            />
          </Field>
          <Field label="Lembrete de revisões">
            <input
              type="time"
              value={settings.evening}
              onChange={(e) => set({ ...settings, evening: e.target.value })}
            />
          </Field>
        </div>
        {connected && vapid && import.meta.env.PROD ? (
          <>
            <button
              className="primary"
              disabled={
                busy ||
                !settings.morning ||
                settings.evening <= settings.morning
              }
              onClick={() =>
                action(async () => {
                  await authorizePush(account);
                  if (
                    await save(
                      [
                        {
                          ...settings,
                          enabled: true,
                          zone: Intl.DateTimeFormat().resolvedOptions()
                            .timeZone,
                        },
                      ],
                      "Avisos ativados.",
                    )
                  )
                    close();
                })
              }
            >
              <Bell />
              {localStorage.getItem("pl-push") === account
                ? "Atualizar horários"
                : "Ativar neste aparelho"}
            </button>
            {prefs.enabled && (
              <button
                onClick={() =>
                  action(async () => {
                    await disablePush(account, true);
                    if (await save([{ ...settings, enabled: false }])) close();
                  })
                }
              >
                Desativar avisos na conta
              </button>
            )}
          </>
        ) : (
          <>
            {!connected && canNotify() && (
              <button
                className="primary"
                disabled={
                  busy ||
                  !settings.morning ||
                  settings.evening <= settings.morning
                }
                onClick={() =>
                  action(async () => {
                    if (!prefs.enabled) await enableLocal();
                    if (
                      await save(
                        [{ ...settings, enabled: !prefs.enabled }],
                        prefs.enabled
                          ? "Avisos locais desativados."
                          : "Avisos ativados com o aplicativo aberto.",
                      )
                    )
                      close();
                  })
                }
              >
                <Bell />
                {prefs.enabled
                  ? "Desativar avisos locais"
                  : "Ativar avisos com o app aberto"}
              </button>
            )}
            <small>
              Os lembretes ficam em Hoje. Avisos com o app fechado exigem conta,
              instalação com HTTPS e serviço de notificações configurado.
            </small>
          </>
        )}
        <button
          disabled={
            busy || !settings.morning || settings.evening <= settings.morning
          }
          className="secondary"
          onClick={async () => {
            if (await save([settings], "Preferências salvas.")) close();
          }}
        >
          Salvar horários
        </button>
        {settings.evening <= settings.morning && (
          <small>Escolha um horário de revisão após o resumo.</small>
        )}
      </div>
    </Dialog>
  );
}
