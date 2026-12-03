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

export interface MealPhotoEstimate {
  label: string;
  kcal: number;
  kcal_min: number;
  kcal_max: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  confidence: "ridicata" | "medie" | "scazuta";
  uncertainty_note: string;
}

export async function handleEstimateMealPhotoRequest(
  req: Request,
  env: { fetchImpl: typeof fetch; apiKey: string; model?: string },
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metodă nepermisă." }, 405);

  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Autentificare necesară." }, 401);
  if (!env.apiKey) return json({ error: "Serviciul AI nu este configurat." }, 503);

  let body: { image?: { mimeType?: string; data?: string } } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "Corp JSON invalid." }, 400);
  }

  const base64 = body.image?.data;
  const mimeType = body.image?.mimeType || "image/jpeg";
  if (!base64 || typeof base64 !== "string" || base64.length > 8_000_000) {
    return json({ error: "Imagine lipsă sau prea mare." }, 400);
  }

  const model = env.model || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.apiKey)}`;
  const prompt =
    "Analizează fotografia acestei mese și întoarce strict un JSON cu câmpurile: " +
    'label (nume scurt în română), kcal (întreg), kcal_min (întreg), kcal_max (întreg), ' +
    'protein_g (număr sau null), carbs_g (număr sau null), fat_g (număr sau null), ' +
    'confidence ("ridicata"|"medie"|"scazuta"), uncertainty_note (frază scurtă în română despre posibilele erori de porție/ulei/sos).';

  const res = await env.fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  if (!res.ok) return json({ error: "Nu am putut estima fotografia mesei." }, 502);
  const raw = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: "Răspuns gol de la model." }, 502);

  try {
    const parsed = JSON.parse(text) as MealPhotoEstimate;
    return json(parsed);
  } catch {
    return json({ error: "Nu am putut interpreta estimarea." }, 502);
  }
}
