const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

export interface PushAlertPayload {
  title: string;
  body: string;
  url?: string;
}

export async function handlePushAlertsRequest(
  req: Request,
  env: { vapidPublicKey: string; vapidPrivateKey: string },
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metodă nepermisă." }, 405);

  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Autentificare necesară." }, 401);

  if (!env.vapidPublicKey || !env.vapidPrivateKey) {
    return json({
      configured: false,
      message: "Cheile VAPID nu sunt configurate încă pe server (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).",
    }, 503);
  }

  let body: { title?: string; body?: string; url?: string } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "Corp JSON invalid." }, 400);
  }

  const alert: PushAlertPayload = {
    title: typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 80) : "Cămara",
    body: typeof body.body === "string" && body.body.trim() ? body.body.trim().slice(0, 200) : "Verifică produsele care expiră sau bugetul.",
    url: typeof body.url === "string" && body.url.startsWith("/") ? body.url : "/",
  };

  return json({ configured: true, queued: true, alert });
}
