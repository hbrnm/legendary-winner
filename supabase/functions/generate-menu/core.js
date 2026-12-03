// Generat de scripts/build-functions.mjs din src/lib/server/. Nu edita de mână: npm run build:functions.

// src/lib/server/generate-menu.ts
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
async function handleGenerateMenuRequest(req, env) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metodă nepermisă." }, 405);
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Autentificare necesară." }, 401);
  if (!env.apiKey) return json({ error: "Serviciul AI nu este configurat." }, 503);
  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Corp JSON invalid." }, 400);
  }
  if (!Array.isArray(body.days) || body.days.length === 0 || !Array.isArray(body.safeRecipes) || body.safeRecipes.length === 0) {
    return json({ error: "Date insuficiente pentru generarea meniului." }, 400);
  }
  const safeIds = new Set(body.safeRecipes.map((r) => r.id));
  const model = env.model || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.apiKey)}`;
  const prompt = `Ești un bucătar planificator pentru o familie din România. Alcătuiește un meniu echilibrat și variat pentru zilele și momentele cerute, folosind EXCLUSIV id-urile de rețete din safeRecipes (care sunt deja verificate pentru alergeni). Prioritizează rețetele care valorifică produsele ce expiră curând și evită repetarea aceleiași rețete în zile consecutive.

Date intrare: ${JSON.stringify({
    days: body.days.slice(0, 7),
    slots: body.slots.slice(0, 4),
    safeRecipes: body.safeRecipes.slice(0, 80),
    expiringProducts: (body.expiringProducts ?? []).slice(0, 20),
    pantryProducts: (body.pantryProducts ?? []).slice(0, 30),
    preferences: (body.preferences ?? []).slice(0, 20),
    servings: body.servings
  })}

Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "items": [{"date": string, "slot": string, "recipe_id": string, "reason": string}]}.`;
  const res = await env.fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });
  if (!res.ok) return json({ error: "Nu am putut genera meniul cu AI." }, 502);
  const raw = await res.json();
  const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: "Răspuns gol de la model." }, 502);
  try {
    const parsed = JSON.parse(text);
    const items = (parsed.items ?? []).filter(
      (i) => typeof i.date === "string" && typeof i.slot === "string" && safeIds.has(i.recipe_id)
    );
    return json({
      summary: typeof parsed.summary === "string" ? parsed.summary : `Am pregătit ${items.length} mese cu AI.`,
      confidence: parsed.confidence === "ridicata" || parsed.confidence === "scazuta" ? parsed.confidence : "medie",
      items
    });
  } catch {
    return json({ error: "Nu am putut interpreta meniul generat." }, 502);
  }
}
export {
  handleGenerateMenuRequest
};
