// Generat de scripts/build-functions.mjs din src/lib/server/. Nu edita de mână: npm run build:functions.

// src/lib/server/ai-assistant.ts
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
async function handleAiAssistantRequest(req, env) {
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
  let prompt = "";
  if (body.kind === "expiring_ideas") {
    prompt = `Ești un bucătar practic pentru o familie din România. Propune 3 idei rapide de gătit folosind produsele care expiră curând și ce mai este în cămară. NU include ingrediente care conțin alergenii familiei.
Date: ${JSON.stringify({
      expiringItems: (body.expiringItems ?? []).slice(0, 15),
      pantryItems: (body.pantryItems ?? []).slice(0, 25),
      excludedAllergens: body.allergens ?? []
    })}
Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "ideas": [{"title": string, "description": string, "uses": string[]}]}.`;
  } else if (body.kind === "categorize_diverse") {
    prompt = `Asociază fiecare produs din \`items\` cu cea mai potrivită categorie din \`categories\` (exclus \`diverse\`).
Date: ${JSON.stringify({
      items: (body.items ?? []).slice(0, 30),
      categories: (body.categories ?? []).filter((c) => c.id !== "diverse")
    })}
Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "suggestions": [{"key": string, "category_id": string, "reason": string}]}.`;
  } else if (body.kind === "budget_summary") {
    prompt = `Ești un analist financiar de familie în România. Oferă 3 observații scurte, concrete și constructive în română pe baza cheltuielilor și economiilor lunare.
Date: ${JSON.stringify(body)}
Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "insights": [string, string, string]}.`;
  } else {
    return json({ error: "Tip de cerere necunoscut." }, 400);
  }
  const model = env.model || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.apiKey)}`;
  const res = await env.fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" }
    })
  });
  if (!res.ok) return json({ error: "Serviciul AI nu a putut răspunde acum." }, 502);
  const raw = await res.json();
  const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: "Răspuns gol de la model." }, 502);
  try {
    const parsed = JSON.parse(text);
    if (body.kind === "categorize_diverse") {
      const validCats = new Set((body.categories ?? []).map((c) => c.id));
      const validKeys = new Set((body.items ?? []).map((i) => i.key));
      const rawSuggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
      parsed.suggestions = rawSuggestions.filter(
        (s) => typeof s === "object" && s !== null && typeof s.key === "string" && validKeys.has(s.key) && typeof s.category_id === "string" && validCats.has(s.category_id) && s.category_id !== "diverse"
      );
    }
    return json(parsed);
  } catch {
    return json({ error: "Nu am putut interpreta răspunsul AI." }, 502);
  }
}
export {
  handleAiAssistantRequest
};
