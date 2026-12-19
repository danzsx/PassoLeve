import { createClient } from "npm:@supabase/supabase-js@2";
import push from "npm:web-push@3.6.7";
const env = (name: string) => Deno.env.get(name) || "";
function validEndpoint(url: string) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      ([
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(u.hostname) ||
        u.hostname.endsWith(".push.apple.com") ||
        u.hostname.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
}
Deno.serve(async (req) => {
  if (
    req.method !== "POST" ||
    !env("CRON_SECRET") ||
    req.headers.get("x-cron-secret") !== env("CRON_SECRET")
  )
    return new Response(null, { status: 403 });
  const db = createClient(
    env("SUPABASE_URL"),
    env("SUPABASE_SERVICE_ROLE_KEY"),
  );
  push.setVapidDetails(
    env("VAPID_CONTACT"),
    env("VAPID_PUBLIC_KEY"),
    env("VAPID_PRIVATE_KEY"),
  );
  const { data, error } = await db.rpc("pl_claim_alerts");
  if (error) return new Response(null, { status: 500 });
  let delivered = 0;
  for (let i = 0; i < data.length; i += 10) {
    await Promise.all(
      data.slice(i, i + 10).map(async (r: (typeof data)[number]) => {
        const sub = r.subscription;
        if (!validEndpoint(sub?.endpoint)) return;
        const weekly =
          r.weekly == null
            ? ""
            : r.weekly === 1
              ? "Uma sessão nos últimos 7 dias. "
              : r.weekly + " sessões nos últimos 7 dias. ";
        const body =
          r.notice === "morning"
            ? weekly +
              (r.pending
                ? "Seu plano inclui revisões para hoje. Vamos começar?"
                : "Seu plano de hoje está pronto. Vamos dar o primeiro passo?")
            : "Há revisões para hoje. Que tal retomar uma questão?";
        try {
          await push.sendNotification(
            sub,
            JSON.stringify({
              title: "Cora · Passo Leve",
              body,
              tag: r.local_day + "-" + r.notice,
            }),
            { TTL: 600, timeout: 5000 },
          );
          delivered++;
        } catch (e) {
          if ([404, 410].includes((e as { statusCode: number }).statusCode)) {
            await db
              .from("pl_devices")
              .delete()
              .eq("owner", r.account)
              .eq("device", r.device)
              .eq("subscription->>endpoint", sub.endpoint);
          }
        }
      }),
    );
  }
  return Response.json({ claimed: data.length, delivered });
});
