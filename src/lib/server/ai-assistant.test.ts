import { describe, expect, it, vi } from "vitest";
import { handleAiAssistantRequest } from "./ai-assistant";

function jsonBody(kind: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ kind, ...extra });
}

const AUTH = "Bearer token";

function req(method: string, body?: string, authHeader?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (authHeader !== undefined) headers.authorization = authHeader;
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = body;
  return new Request("https://example.com/functions/v1/ai-assistant", init);
}

function env(fetchImpl: ReturnType<typeof vi.fn>, apiKey?: string, model?: string) {
  return { fetchImpl, apiKey, model } as { fetchImpl: typeof fetch; apiKey: string; model?: string };
}

function okResponse(text: string) {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

describe("handleAiAssistantRequest", () => {
  it("OPTIONS răspunde 200 fără prea multe cereri", async () => {
    const res = await handleAiAssistantRequest(new Request("https://x", { method: "OPTIONS" }), env(vi.fn()));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("GET este respins 405", async () => {
    const res = await handleAiAssistantRequest(req("GET"), env(vi.fn()));
    expect(res.status).toBe(405);
    expect(await res.json()).toEqual({ error: "Metodă nepermisă." });
  });

  it("fără antetul de autentificare este respins 401", async () => {
    const res = await handleAiAssistantRequest(req("POST", ""), env(vi.fn()));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Autentificare necesară." });
  });

  it("token fără Bearer este respins 401", async () => {
    const res = await handleAiAssistantRequest(req("POST", "", "Token abc"), env(vi.fn()));
    expect(res.status).toBe(401);
  });

  it("fără cheie API configurată returnează 503", async () => {
    const res = await handleAiAssistantRequest(req("POST", jsonBody("budget_summary"), AUTH), env(vi.fn(), undefined));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Serviciul AI nu este configurat." });
  });

  it("corp JSON invalid returnează 400", async () => {
    const res = await handleAiAssistantRequest(req("POST", "nu-e-json", AUTH), env(vi.fn(), "api-key-123"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Corp JSON invalid." });
  });

  it("tip de cerere necunoscut returnează 400", async () => {
    const res = await handleAiAssistantRequest(req("POST", jsonBody("ceva_nestiu", {}), AUTH), env(vi.fn(), "api-key-123"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Tip de cerere necunoscut." });
  });

  it("expiring_ideas trimite promptul corect și returnează ideile", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse(JSON.stringify({
      summary: "3 idei rapide.",
      confidence: "medie",
      ideas: [{ title: "Supă de legume", description: "Folosește morcovi.", uses: ["supă"] }],
    })));
    const body = {
      expiringItems: ["Lapte", "Morcovi"],
      pantryItems: ["Cartofi", "Ceapă"],
      allergens: ["Gluten"],
    };
    const res = await handleAiAssistantRequest(req("POST", jsonBody("expiring_ideas", body), AUTH), env(fetchImpl, "api-key-123"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.confidence).toBe("medie");
    expect(data.ideas[0].title).toBe("Supă de legume");

    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain("models/gemini-2.5-flash:generateContent");
    expect(init.method).toBe("POST");
    const sent = JSON.parse(String(init.body));
    expect(sent.contents[0].parts[0].text).toContain("Lapte");
    expect(sent.contents[0].parts[0].text).toContain("Gluten");
    expect(sent.generationConfig.responseMimeType).toBe("application/json");
  });

  it("categorize_diverse filtrează categoria 'diverse' și cheile invalide", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse(JSON.stringify({
      summary: "Sugestii.",
      confidence: "ridicata",
      suggestions: [
        { key: "mere", category_id: "fructe", reason: "Fruct." },
        { key: "inexistent", category_id: "fructe", reason: "Cheie invalidă" },
        { key: "paine", category_id: "diverse", reason: "Nu se poate" },
        { key: "lapte", category_id: "lactate", reason: "Lactat." },
      ],
    })));
    const body = {
      items: [{ key: "mere", label: "Mere" }, { key: "lapte", label: "Lapte" }],
      categories: [{ id: "fructe", name: "Fructe" }, { id: "lactate", name: "Lactate" }, { id: "diverse", name: "Diverse" }],
    };
    const res = await handleAiAssistantRequest(
      req("POST", jsonBody("categorize_diverse", body), AUTH),
      env(fetchImpl, "api-key-123")
    );
    const data = await res.json();
    expect(data.suggestions).toHaveLength(2);
    expect(data.suggestions.map((s: { key: string }) => s.key)).toEqual(["mere", "lapte"]);
  });

  it("budget_summary returnează observațiile", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse(JSON.stringify({
      summary: "Analiză lunară.",
      confidence: "scazuta",
      insights: ["Ai cheltuit mult pe fructe.", "Economii mici.", "Verifică promoțiile."],
    })));
    const body = {
      month: "Martie 2026",
      totalSpent: 1200,
      budgetAmount: 1000,
      prevTotalSpent: null,
      topCategories: [{ label: "Fructe", amount: 300 }],
      actualPromoSavings: 50,
      totalSaved: 200,
    };
    const res = await handleAiAssistantRequest(
      req("POST", jsonBody("budget_summary", body), AUTH),
      env(fetchImpl, "api-key-123")
    );
    const data = await res.json();
    expect(data.insights).toHaveLength(3);
    expect(data.confidence).toBe("scazuta");
  });

  it("serviciul AI neavailable returnează 502", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("eroare", { status: 502 }));
    const res = await handleAiAssistantRequest(req("POST", jsonBody("budget_summary"), AUTH), env(fetchImpl, "api-key-123"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Serviciul AI nu a putut răspunde acum." });
  });

  it("răspuns gol de la model returnează 502", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse(""));
    const res = await handleAiAssistantRequest(req("POST", jsonBody("budget_summary"), AUTH), env(fetchImpl, "api-key-123"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Răspuns gol de la model." });
  });

  it("răspuns neinterpretabil de la model returnează 502", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse("nu-e-json"));
    const res = await handleAiAssistantRequest(req("POST", jsonBody("budget_summary"), AUTH), env(fetchImpl, "api-key-123"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Nu am putut interpreta răspunsul AI." });
  });

  it("folosește modelul personalizat dacă este transmis", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse(JSON.stringify({ summary: "x", confidence: "ridicata", insights: ["a"] })));
    await handleAiAssistantRequest(req("POST", jsonBody("budget_summary"), AUTH), env(fetchImpl, "k", "gemini-1.5-flash"));
    const [url] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain("models/gemini-1.5-flash:generateContent");
  });
});
