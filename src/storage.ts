import { createClient } from "@supabase/supabase-js";
import { openDB } from "idb";
import {
  day,
  type DB,
  type Entry,
  items,
  now,
  type Pref,
  schedule,
} from "./model";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloud = url && key ? createClient(url, key) : null;
export const vapid = import.meta.env.VITE_VAPID_PUBLIC_KEY;
export const aiReady = !!cloud && !!import.meta.env.VITE_AI_PROVIDER;
export const uid = () => localStorage.getItem("pl-account") || "local";
const storage = openDB("passo-leve-v1", 1, {
  upgrade(db) {
    db.createObjectStore("records");
    db.createObjectStore("dirty");
  },
});
const range = (account: string) =>
  IDBKeyRange.bound(account + ":", account + ":\uffff");
const changed = new BroadcastChannel("passo-leve-updates");
export function listen(f: () => void) {
  changed.onmessage = f;
  return () => {
    changed.onmessage = null;
  };
}
export async function read(account: string) {
  const local = await storage;
  const tx = local.transaction(["records", "dirty"]);
  const rows: Entry[] = await tx.objectStore("records").getAll(range(account));
  const dirty = await tx.objectStore("dirty").count(range(account));
  return { db: Object.fromEntries(rows.map((r) => [r.id, r])) as DB, dirty };
}
export async function write(account: string, rows: Entry[], remote = false) {
  const db = await storage;
  const tx = db.transaction(["records", "dirty"], "readwrite");
  const data = tx.objectStore("records"),
    pending = tx.objectStore("dirty");
  for (const row of rows) {
    const k = account + ":" + row.id;
    const old: Entry | undefined = await data.get(k);
    if (
      remote &&
      old?.stamp &&
      (old.stamp > row.stamp! ||
        (old.stamp === row.stamp && (await pending.get(k))))
    )
      continue;
    const value = remote
      ? row
      : {
          ...row,
          stamp: new Date(
            Math.max(Date.now(), old?.stamp ? Date.parse(old.stamp) + 1 : 0),
          ).toISOString(),
        };
    await data.put(value, k);
    if (!remote && account !== "local") await pending.put(value.stamp, k);
    else await pending.delete(k);
  }
  await tx.done;
  changed.postMessage("refresh");
}
export function exportDB(db: DB, active: string) {
  const blob = new Blob(
    [
      JSON.stringify({
        appName: "Passo Leve",
        version: 1,
        active,
        exportedAt: now(),
        entries: Object.values(db).filter(
          (v) => v.kind !== "pref" && !v.removed,
        ),
      }),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "passo-leve-" + day() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
async function checkAccount(account: string) {
  if (
    !cloud ||
    account === "local" ||
    (await cloud.auth.getSession()).data.session?.user.id !== account
  )
    throw Error("Entre novamente na sua conta para sincronizar.");
}
export function readImage(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(blob);
  });
}
async function prepare(row: Entry, account: string) {
  if (
    row.kind !== "mistake" ||
    !row.image ||
    !row.image.startsWith("data:image/")
  )
    return row;
  const path = account + "/" + row.id + "-" + Date.parse(row.stamp!) + ".jpg";
  const file = await (await fetch(row.image)).blob();
  const { error } = await cloud!.storage
    .from("caderno")
    .upload(path, file, { contentType: file.type, upsert: true });
  if (error) throw error;
  return { ...row, image: path };
}
async function restore(row: Entry, account: string) {
  if (row.kind !== "mistake" || !row.image) return row;
  if (!row.image.startsWith(account + "/"))
    throw Error("Referência de imagem inválida.");
  const { data, error } = await cloud!.storage
    .from("caderno")
    .download(row.image);
  if (error) throw error;
  return { ...row, image: await readImage(data) };
}
export async function sync(account: string) {
  await checkAccount(account);
  const local = await storage;
  const keys = await local.getAllKeys("dirty", range(account));
  for (let i = 0; i < keys.length; i += 80) {
    await checkAccount(account);
    const rows: Entry[] = await Promise.all(
      keys.slice(i, i + 80).map((k) => local.get("records", k)),
    );
    const outgoing = [];
    for (const row of rows) outgoing.push(await prepare(row, account));
    const { error } = await cloud!.rpc("pl_merge", {
      batch: outgoing,
      expected_owner: account,
    });
    if (error) throw error;
    const tx = local.transaction("dirty", "readwrite");
    for (const row of rows) {
      const k = account + ":" + row.id;
      if ((await tx.store.get(k)) === row.stamp) await tx.store.delete(k);
    }
    await tx.done;
  }
  let pos = 0;
  const { db } = await read(account);
  for (;;) {
    await checkAccount(account);
    const { data, error } = await cloud!
      .from("pl_records")
      .select("body")
      .eq("owner", account)
      .order("rid")
      .range(pos, pos + 199);
    if (error) throw error;
    const rows: Entry[] = [];
    for (const r of data) {
      const row = r.body as Entry;
      const current = db[row.id];
      if (
        !current?.stamp ||
        current.stamp < row.stamp! ||
        (current.stamp === row.stamp &&
          !equalData(
            current.kind === "mistake" && current.image
              ? {
                  ...current,
                  image:
                    account +
                    "/" +
                    current.id +
                    "-" +
                    Date.parse(current.stamp!) +
                    ".jpg",
                }
              : current,
            row,
          ))
      )
        rows.push(await restore(row, account));
    }
    if (rows.length) await write(account, rows, true);
    if (data.length < 200) break;
    pos += 200;
  }
  await checkAccount(account);
  const latest = await read(account);
  const pref = items(latest.db, "pref")[0];
  if (pref) await refreshReminders(account, latest.db, pref);
  return latest;
}
function equalData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const entries = Object.entries(a).filter(([, v]) => v !== undefined);
  return (
    entries.length === Object.keys(b).length &&
    entries.every(
      ([k, v]) =>
        Object.hasOwn(b, k) && equalData(v, (b as Record<string, unknown>)[k]),
    )
  );
}
async function refreshReminders(owner: string, db: DB, pref: Pref) {
  const attempts = items(db, "attempt");
  const dues = items(db, "mistake")
    .filter((e) => !e.closed)
    .map((e) => schedule(e, attempts).due);
  for (const t of items(db, "topic")) if (t.due) dues.push(t.due);
  const { error } = await cloud!.from("pl_reminders").upsert({
    owner,
    earliest: dues.sort()[0] || null,
    zone: pref.zone,
    morning: pref.morning,
    evening: pref.evening,
    enabled: pref.enabled,
    revision: pref.stamp,
  });
  if (error) throw error;
}
export const deviceId = () => {
  let id = localStorage.getItem("pl-device");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("pl-device", id);
  }
  return id;
};
export async function authorizePush(account: string) {
  if (
    !vapid ||
    !cloud ||
    account === "local" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  )
    throw Error(
      "Ative o serviço de avisos e use um navegador compatível com o app instalado.",
    );
  const granted = await Notification.requestPermission();
  if (granted !== "granted")
    throw Error(
      "Avisos sem permissão. Suas revisões ficam disponíveis em Hoje.",
    );
  await checkAccount(account);
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapid,
    }));
  const { error } = await cloud.from("pl_devices").upsert({
    owner: account,
    device: deviceId(),
    subscription: sub.toJSON(),
    mobile:
      matchMedia("(pointer:coarse)").matches ||
      /Mobile|Android/i.test(navigator.userAgent),
    active_at: now(),
  });
  if (error) throw error;
  localStorage.setItem("pl-push", account);
}
export async function disablePush(account: string, all = false) {
  if (!cloud || account === "local") return;
  if (all) {
    const { error } = await cloud
      .from("pl_reminders")
      .update({ enabled: false })
      .eq("owner", account);
    if (error) throw error;
  }
  const { error } = await cloud
    .from("pl_devices")
    .delete()
    .eq("owner", account)
    .eq("device", deviceId());
  if (error) throw error;
  localStorage.removeItem("pl-push");
  if ("serviceWorker" in navigator)
    await (
      await (
        await navigator.serviceWorker.getRegistration()
      )?.pushManager?.getSubscription()
    )?.unsubscribe();
}
export async function presence(owner: string, active: boolean) {
  if (
    !cloud ||
    owner === "local" ||
    localStorage.getItem("pl-push") !== owner ||
    !navigator.onLine
  )
    return;
  await cloud
    .from("pl_devices")
    .update({ active_at: active ? now() : null })
    .eq("owner", owner)
    .eq("device", deviceId());
}
export async function assist(text: string) {
  const { data, error } = await cloud!.functions.invoke("interpretar", {
    body: { text },
  });
  if (error || !data?.outline)
    throw Error(
      "Não foi possível obter uma sugestão. Seu texto continua disponível.",
    );
  return String(data.outline);
}
