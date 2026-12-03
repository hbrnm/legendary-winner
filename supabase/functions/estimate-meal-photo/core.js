// Generat de scripts/build-functions.mjs din src/lib/server/. Nu edita de mână: npm run build:functions.

// src/lib/server/estimate-meal-photo.ts
var CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type"
};
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "content-type": "application/json" }
  });
}
async function handleEstimateMealPhotoRequest(req, env) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metodă nepermisă." }, 405);
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Autentificare necesară." }, 401);
  if (!env.apiKey) return json({ error: "Serviciul AI nu este configurat." }, 503);
  let body = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Corp JSON invalid." }, 400);
  }
  const base64 = body.image?.data;
  const mimeType = body.image?.mimeType || "image/jpeg";
  if (!base64 || typeof base64 !== "string" || base64.length > 8e6) {
    return json({ error: "Imagine lipsă sau prea mare." }, 400);
  }
  const model = env.model || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.apiKey)}`;
  const prompt = 'Analizează fotografia acestei mese și întoarce strict un JSON cu câmpurile: label (nume scurt în română), kcal (întreg), kcal_min (întreg), kcal_max (întreg), protein_g (număr sau null), carbs_g (număr sau null), fat_g (număr sau null), confidence ("ridicata"|"medie"|"scazuta"), uncertainty_note (frază scurtă în română despre posibilele erori de porție/ulei/sos).';
  const res = await env.fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });
  if (!res.ok) return json({ error: "Nu am putut estima fotografia mesei." }, 502);
  const raw = await res.json();
  const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: "Răspuns gol de la model." }, 502);
  try {
    const parsed = JSON.parse(text);
    return json(parsed);
  } catch {
    return json({ error: "Nu am putut interpreta estimarea." }, 502);
  }
}
export {
  handleEstimateMealPhotoRequest
};
