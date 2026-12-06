import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { buildExpiryAlerts, secretMatches } from "./core.js";

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, x-push-cron-secret",
  "access-control-allow-methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json" },
  });
}

function dateInTimeZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Metodă nepermisă." }, 405);

  const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
  if (!secretMatches(cronSecret, req.headers.get("x-push-cron-secret"))) {
    return json({ error: "Autentificare invalidă." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "";

  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return json({ error: "Configurația push de pe server este incompletă." }, 503);
  }

  const timeZone = Deno.env.get("PUSH_TIME_ZONE") || "Europe/Bucharest";
  const today = dateInTimeZone(timeZone);
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {\n    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);\n  } catch {\n    return json({ error: "Cheile VAPID de pe server sunt invalide." }, 503);\n  }

  const { data: pantryItems, error: pantryError } = await supabase
    .from("pantry_items")
    .select("household_id, name, expires_on")
    .is("deleted_at", null)
    .gt("quantity", 0)
    .eq("expires_on", (() => {
      const d = new Date(`${today}T12:00:00.000Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      return d.toISOString().slice(0, 10);
    })());

  if (pantryError) return json({ error: "Nu am putut citi produsele din cămară." }, 500);

  const alerts = buildExpiryAlerts(pantryItems ?? [], today);
  if (!alerts.length) return json({ ok: true, date: today, households: 0, sent: 0, failed: 0, removed: 0 });

  const householdIds = alerts.map((alert) => alert.householdId);
  const { data: subscriptions, error: subscriptionsError } = await supabase
    .from("push_subscriptions")
    .select("id, household_id, endpoint, p256dh, auth")
    .eq("notify_expiry", true)
    .in("household_id", householdIds);

  if (subscriptionsError) return json({ error: "Nu am putut citi abonamentele push." }, 500);

  const alertByHousehold = new Map(alerts.map((alert) => [alert.householdId, alert]));
  let sent = 0;
  let failed = 0;
  let removed = 0;

  for (const subscription of subscriptions ?? []) {
    const alert = alertByHousehold.get(subscription.household_id);
    if (!alert) continue;
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify({ title: alert.title, body: alert.body, url: alert.url }),
      );
      sent++;
    } catch (error) {
      const statusCode = typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode?: unknown }).statusCode)
        : 0;
      if (statusCode === 404 || statusCode === 410) {
        const { error: deleteError } = await supabase.from("push_subscriptions").delete().eq("id", subscription.id);
        if (deleteError) failed++;
        else removed++;
      } else {
        failed++;
      }
    }
  }

  return json({ ok: failed === 0, date: today, households: alerts.length, subscriptions: subscriptions?.length ?? 0, sent, failed, removed });
});
