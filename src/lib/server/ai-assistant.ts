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

export type AiAssistantRequest =
  | {
      kind: "expiring_ideas";
      expiringItems: string[];
      pantryItems: string[];
      allergens: string[];
    }
  | {
      kind: "categorize_diverse";
      items: Array<{ key: string; label: string }>;
      categories: Array<{ id: string; name: string }>;
    }
  | {
      kind: "budget_summary";
      month: string;
      totalSpent: number;
      budgetAmount: number | null;
      prevTotalSpent: number | null;
      topCategories: Array<{ label: string; amount: number }>;
      actualPromoSavings: number;
      totalSaved: number;
    };

export async function handleAiAssistantRequest(
  req: Request,
  env: { fetchImpl: typeof fetch; apiKey: string; model?: string },
): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Metodă nepermisă." }, 405);

  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Autentificare necesară." }, 401);
  if (!env.apiKey) return json({ error: "Serviciul AI nu este configurat." }, 503);

  let body: AiAssistantRequest;
  try {
    body = (await req.json()) as AiAssistantRequest;
  } catch {
    return json({ error: "Corp JSON invalid." }, 400);
  }

  let prompt = "";
  if (body.kind === "expiring_ideas") {
    prompt =
      "Ești un bucătar practic pentru o familie din România. Propune 3 idei rapide de gătit folosind produsele care expiră curând și ce mai este în cămară. " +
      "NU include ingrediente care conțin alergenii familiei.\n" +
      `Date: ${JSON.stringify({
        expiringItems: (body.expiringItems ?? []).slice(0, 15),
        pantryItems: (body.pantryItems ?? []).slice(0, 25),
        excludedAllergens: body.allergens ?? [],
      })}\n` +
      'Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "ideas": [{"title": string, "description": string, "uses": string[]}]}.';
  } else if (body.kind === "categorize_diverse") {
    prompt =
      "Asociază fiecare produs din `items` cu cea mai potrivită categorie din `categories` (exclus `diverse`).\n" +
      `Date: ${JSON.stringify({
        items: (body.items ?? []).slice(0, 30),
        categories: (body.categories ?? []).filter((c) => c.id !== "diverse"),
      })}\n` +
      'Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "suggestions": [{"key": string, "category_id": string, "reason": string}]}.';
  } else if (body.kind === "budget_summary") {
    prompt =
      "Ești un analist financiar de familie în România. Oferă 3 observații scurte, concrete și constructive în română pe baza cheltuielilor și economiilor lunare.\n" +
      `Date: ${JSON.stringify(body)}\n` +
      'Întoarce strict JSON: {"summary": string, "confidence": "ridicata"|"medie"|"scazuta", "insights": [string, string, string]}.';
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
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  if (!res.ok) return json({ error: "Serviciul AI nu a putut răspunde acum." }, 502);
  const raw = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return json({ error: "Răspuns gol de la model." }, 502);

  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (body.kind === "categorize_diverse") {
      const validCats = new Set((body.categories ?? []).map((c) => c.id));
      const validKeys = new Set((body.items ?? []).map((i) => i.key));
      const rawSuggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
      parsed.suggestions = rawSuggestions.filter(
        (s): s is { key: string; category_id: string; reason: string } =>
          typeof s === "object" &&
          s !== null &&
          typeof (s as { key?: unknown }).key === "string" &&
          validKeys.has((s as { key: string }).key) &&
          typeof (s as { category_id?: unknown }).category_id === "string" &&
          validCats.has((s as { category_id: string }).category_id) &&
          (s as { category_id: string }).category_id !== "diverse",
      );
    }
    return json(parsed);
  } catch {
    return json({ error: "Nu am putut interpreta răspunsul AI." }, 502);
  }
}
