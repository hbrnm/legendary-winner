import { describe, expect, it, vi } from "vitest";
import {
  GEMINI_DEFAULT_MODEL,
  READ_RECIPE_LIMITS,
  RECIPE_PHOTO_SCHEMA,
  geminiRecipeReader,
  handleRecipePhotoRequest,
  readRecipeImages,
  type ReadRecipeDeps,
  type RecipePhotoInput,
} from "./read-recipe";

// Funcția Edge read-recipe, fără rețea: Gemini și limita de cereri sunt simulate.

const photo1: RecipePhotoInput = { mimeType: "image/jpeg", data: "/9j/4AAQSkZJRgABAQ==" };
const photo2: RecipePhotoInput = { mimeType: "image/png", data: "iVBORw0KGgoAAAANSUhEUg==" };

const RECIPE_JSON = {
  error: null,
  name: "Ciorbă de perișoare",
  description: "O rețetă tradițională.",
  servings: 6,
  prep_minutes: 25,
  cook_minutes: 40,
  ingredients: ["500 g carne tocată", "2 morcovi"],
  steps: ["Formează perișoarele.", "Fierbe totul 40 de minute."],
};

function deps(answer: unknown = RECIPE_JSON, quota: boolean | null = true): ReadRecipeDeps {
  return {
    takeQuota: vi.fn(async () => quota),
    read: vi.fn(async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    }),
  };
}

const post = (body: unknown, auth: string | null = "Bearer token-ana") =>
  new Request("https://proiect.supabase.co/functions/v1/read-recipe", {
    method: "POST",
    headers: auth ? { authorization: auth, "content-type": "application/json" } : { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

async function call(body: unknown, d: ReadRecipeDeps, auth?: string | null) {
  const res = await handleRecipePhotoRequest(post(body, auth), d);
  return { status: res.status, json: await res.json(), cors: res.headers.get("access-control-allow-origin") };
}

describe("readRecipeImages", () => {
  it("acceptă 1..4 fotografii valide", () => {
    expect(readRecipeImages([photo1, photo2])).toEqual({ ok: true, images: [photo1, photo2] });
  });

  it("respinge lista goală, peste limită, tip nepermis sau base64 invalid", () => {
    expect(readRecipeImages([])).toEqual({ ok: false, error: "bad_request" });
    expect(readRecipeImages([photo1, photo1, photo1, photo1, photo1])).toEqual({ ok: false, error: "bad_request" });
    expect(readRecipeImages([{ mimeType: "image/gif", data: photo1.data }])).toEqual({ ok: false, error: "bad_request" });
    expect(readRecipeImages([{ mimeType: "image/jpeg", data: "nu-e-base64!" }])).toEqual({ ok: false, error: "bad_request" });
  });

  it("semnalează too_large atât pe poză individuală, cât și pe total", () => {
    expect(readRecipeImages([{ mimeType: "image/jpeg", data: "A".repeat(READ_RECIPE_LIMITS.maxImage + 4) }])).toEqual({
      ok: false,
      error: "too_large",
    });
    const chunk = "A".repeat(1_500_000);
    expect(
      readRecipeImages([
        { mimeType: "image/jpeg", data: chunk },
        { mimeType: "image/jpeg", data: chunk },
        { mimeType: "image/jpeg", data: chunk },
        { mimeType: "image/jpeg", data: chunk },
      ]),
    ).toEqual({ ok: false, error: "too_large" });
  });
});

describe("handleRecipePhotoRequest", () => {
  it("trimite toate fotografiile la citire și întoarce ciorna verificată", async () => {
    const d = deps({ ...RECIPE_JSON, extra: "ignorat" });
    const res = await call({ images: [photo1, photo2] }, d);
    expect(res).toEqual({
      status: 200,
      cors: "*",
      json: {
        draft: {
          name: "Ciorbă de perișoare",
          description: "O rețetă tradițională.",
          servings: 6,
          prep_minutes: 25,
          cook_minutes: 40,
          ingredients: ["500 g carne tocată", "2 morcovi"],
          steps: ["Formează perișoarele.", "Fierbe totul 40 de minute."],
          source_url: null,
        },
      },
    });
    expect(d.takeQuota).toHaveBeenCalledWith("Bearer token-ana");
    expect(d.read).toHaveBeenCalledWith([photo1, photo2]);
  });

  it("fără token, cerere invalidă sau prea mare nu consumă cotă și nu cheamă modelul", async () => {
    const d = deps();
    expect((await call({ images: [photo1] }, d, null)).json).toEqual({ error: "unauthorized" });
    expect((await call("nu e json", d)).json).toEqual({ error: "bad_request" });
    expect((await call({ images: [] }, d)).json).toEqual({ error: "bad_request" });
    expect((await call({ images: [{ mimeType: "image/jpeg", data: "A".repeat(READ_RECIPE_LIMITS.maxImage + 4) }] }, d)).status).toBe(413);
    const big = new Request("https://f.ro/x", {
      method: "POST",
      headers: { authorization: "Bearer t", "content-length": String(READ_RECIPE_LIMITS.maxBody + 1) },
      body: "{}",
    });
    expect((await handleRecipePhotoRequest(big, d)).status).toBe(413);
    expect(d.takeQuota).not.toHaveBeenCalled();
    expect(d.read).not.toHaveBeenCalled();
    expect((await handleRecipePhotoRequest(new Request("https://f.ro/x", { method: "OPTIONS" }), d)).status).toBe(204);
  });

  it("respectă limita de cereri și tokenul respins de PostgREST", async () => {
    const over = deps(RECIPE_JSON, false);
    expect(await call({ images: [photo1] }, over)).toMatchObject({ status: 429, json: { error: "rate_limited" } });
    expect(over.read).not.toHaveBeenCalled();
    expect((await call({ images: [photo1] }, deps(RECIPE_JSON, null))).json).toEqual({ error: "unauthorized" });
  });

  it("întoarce no_recipe (422) când pozele nu au o rețetă lizibilă și nu scurge text în jurnal", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await call({ images: [photo1] }, deps({ ...RECIPE_JSON, error: "This is a photo of a dog.", ingredients: [], steps: [] }))).toMatchObject({
      status: 422,
      json: { error: "no_recipe" },
    });
    expect(await call({ images: [photo1] }, deps({ ...RECIPE_JSON, ingredients: [], steps: [] }))).toMatchObject({
      status: 422,
      json: { error: "no_recipe" },
    });
    expect(await call({ images: [photo1] }, deps("nu e obiect"))).toMatchObject({ status: 502, json: { error: "failed" } });
    expect(await call({ images: [photo1] }, deps(new Error("Gemini 429")))).toMatchObject({ status: 502, json: { error: "failed" } });
    for (const [line] of log.mock.calls) expect(String(line)).not.toMatch(/dog|perișoare|\/9j\//);
    log.mockRestore();
  });
});

describe("geminiRecipeReader", () => {
  it("trimite toate imaginile ca inlineData și cere JSON după schema RECIPE_PHOTO_SCHEMA", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(RECIPE_JSON) }] } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const read = geminiRecipeReader(fetchFn as unknown as typeof fetch, "test-key");
    const out = await read([photo1, photo2]);
    expect(out).toEqual(RECIPE_JSON);
    const [endpoint, init] = fetchFn.mock.calls[0]!;
    expect(String(endpoint)).toContain(`/models/${GEMINI_DEFAULT_MODEL}:generateContent`);
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const payload = JSON.parse(String(init?.body));
    expect(payload.contents[0].parts).toEqual([
      { inlineData: photo1 },
      { inlineData: photo2 },
    ]);
    expect(payload.generationConfig.responseSchema).toEqual(RECIPE_PHOTO_SCHEMA);
    expect(payload.generationConfig.responseMimeType).toBe("application/json");
  });
});
