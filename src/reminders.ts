import {
  day,
  dayOf,
  duration,
  items,
  plus,
  schedule,
  sum,
  type DB,
  type Pref,
} from "./model";
export const canNotify = () =>
  "Notification" in window &&
  "serviceWorker" in navigator &&
  import.meta.env.PROD;
export async function enableLocal() {
  if (!canNotify() || (await Notification.requestPermission()) !== "granted")
    throw Error(
      "Permita as notificações no navegador ou veja suas revisões em Hoje.",
    );
}
export function reminders(db: DB, pref: Pref, date: Date) {
  const now = date.getHours() * 60 + date.getMinutes(),
    today = day(date);
  const due = (time: string) => {
    const [h, m] = time.split(":").map(Number);
    return now >= h * 60 + m && now < h * 60 + m + 10;
  };
  if (!pref.enabled || !items(db, "exam").length) return [];
  const msgs: { tag: string; body: string }[] = [];
  const attempts = items(db, "attempt");
  const count =
    items(db, "mistake").filter(
      (m) => !m.closed && schedule(m, attempts).due <= today,
    ).length + items(db, "topic").filter((t) => t.due && t.due <= today).length;
  if (due(pref.morning)) {
    const from = day(plus(date, -7));
    const minutes = sum(
      items(db, "session").filter(
        (s) => !s.skipped && dayOf(s.start) >= from && dayOf(s.start) < today,
      ),
      (s) => s.minutes,
    );
    const weekly =
      date.getDay() === 0
        ? duration(minutes) + " de estudo nos últimos 7 dias. "
        : "";
    msgs.push({
      tag: "morning",
      body:
        weekly +
        (count
          ? "Seu plano inclui revisões para hoje. Vamos começar?"
          : "Seu plano de hoje está pronto. Vamos dar o primeiro passo?"),
    });
  }
  if (count && due(pref.evening))
    msgs.push({
      tag: "evening",
      body:
        count === 1
          ? "Falta uma revisão para hoje. Que tal retomá-la?"
          : "Há " + count + " revisões para hoje. Que tal começar por uma?",
    });
  return msgs;
}
export async function notifyLocal(db: DB, pref: Pref) {
  if (!canNotify() || Notification.permission !== "granted" || !pref.enabled)
    return;
  const date = new Date();
  for (const msg of reminders(db, pref, date)) {
    const key = "pl-reminder-" + msg.tag;
    const send = async () => {
      if (localStorage.getItem(key) === day(date)) return;
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg?.active) return;
      await reg.showNotification("Cora · Passo Leve", {
        body: msg.body,
        tag: msg.tag,
        icon: "/icon-192.png",
      });
      localStorage.setItem(key, day(date));
    };
    if (navigator.locks) await navigator.locks.request(key, send);
    else await send();
  }
}
