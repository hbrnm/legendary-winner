import type { Product, UnitCode } from "@/lib/domain/types";
import { decodeEntities, draftFromText, guessLanguage, looksForeign, matchIngredients, metricText, parseIngredientLine, phraseDictionary, splitForTranslation, type RecipeDraft } from "@/lib/domain/recipe-import";
import { ENGLISH_INGREDIENTS } from "@/data/import-en";
import { type AppCtx, UserError } from "./context";
import { productSearchIndex } from "./catalog";
import { visible } from "./queries";

// Importul rețetelor (.tasks/009, etapa 3): din link (funcția Edge
// import-recipe) sau din text lipit (în telefon, merge și offline) se face o
// ciornă pe care formularul rețetei o arată pentru confirmare.

/** Un ingredient din ciornă: potrivit cu un produs (bifat) sau de ales de om (`product_id` null). */
export interface ImportedIngredient {
  /** Rândul original din rețetă. */
  text: string;
  /** Denumirea citită din rând, propusă pentru un produs nou. */
  name: string;
  product_id: string | null;
  quantity: number | null;
  unit: UnitCode | null;
  note: string | null;
  optional: boolean;
  /** Produsele propuse, cele mai potrivite primele. */
  candidates: Pick<Product, "id" | "name">[];
}

export interface PreparedImport {
  draft: RecipeDraft;
  ingredients: ImportedIngredient[];
  /** Traducerea în română (.tasks/012): făcută, nereușită (rămâne originalul) sau deloc (rețeta e deja în română). */
  translation?: "done" | "failed";
}

const englishIngredient = phraseDictionary(ENGLISH_INGREDIENTS);

/** `notes`: observațiile ingredientelor („minced”), câte una pe ingredient; MyMemory nu le traduce. */
type RecipeText = Pick<RecipeDraft, "name" | "description" | "steps"> & { notes?: string[] };

/** Traduce în română textele unei rețete (aceleași câmpuri, același număr de pași). */
export type Translate = (recipe: RecipeText, from: string) => Promise<RecipeText>;

const MYMEMORY = "https://api.mymemory.translated.net/get";

/**
 * Traducerea cu MyMemory, direct din telefon (decizia proprietarului: gratuit,
 * fără cont și fără cheie; ~5.000 de caractere pe zi pentru fiecare telefon).
 * Fiecare text se trimite în bucăți de cel mult 450 de octeți, câte 3 deodată;
 * limita zilnică atinsă sau un răspuns neașteptat sunt erori.
 */
export function myMemoryTranslator(fetchFn: typeof fetch = fetch, timeoutMs = 30_000): Translate {
  return async (recipe, from) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const fields = [recipe.name, recipe.description, ...recipe.steps];
    const chunks = fields.map((text) => splitForTranslation(text));
    const jobs = chunks.flatMap((list, f) => list.map((text, c) => ({ f, c, text })));
    const done: string[][] = chunks.map((list) => list.map(() => ""));
    const one = async (text: string) => {
      const res = await fetchFn(`${MYMEMORY}?q=${encodeURIComponent(text)}&langpair=${from}|ro`, { signal });
      const body = (await res.json().catch(() => null)) as { responseStatus?: number | string; quotaFinished?: boolean; responseData?: { translatedText?: unknown } } | null;
      const out = body?.responseData?.translatedText;
      if (!res.ok || Number(body?.responseStatus) !== 200 || body?.quotaFinished || typeof out !== "string" || /^MYMEMORY WARNING|LIMIT EXCEEDED/i.test(out)) {
        throw new Error(`MyMemory ${body?.responseStatus ?? res.status}`);
      }
      return decodeEntities(out).trim();
    };
    for (let i = 0; i < jobs.length; i += 3) {
      await Promise.all(jobs.slice(i, i + 3).map(async (j) => (done[j.f][j.c] = await one(j.text))));
    }
    const joined = done.map((list) => list.join(" "));
    return { name: joined[0], description: joined[1], steps: joined.slice(2) };
  };
}

/** Cererea către funcția Edge translate-recipe (Gemini, cu cont). */
export type TranslateCall = (body: { recipe: RecipeText }) => Promise<Response>;

/** Traducerea prin server (Gemini): un răspuns fără rețetă e o eroare. */
export function serverTranslator(call: TranslateCall): Translate {
  return async (recipe) => {
    const res = await call({ recipe });
    const body = (await res.json().catch(() => null)) as { recipe?: RecipeText } | null;
    if (!res.ok || !body?.recipe) throw new Error(`translate-recipe ${res.status}`);
    return body.recipe;
  };
}

/** Prima traducere care reușește: Gemini, iar dacă nu merge (limita gratuită, eroare), MyMemory. */
export function firstWorking(...translators: Translate[]): Translate {
  return async (recipe, from) => {
    let last: unknown;
    for (const t of translators) {
      try {
        return await t(recipe, from);
      } catch (e) {
        last = e;
      }
    }
    throw last;
  };
}

/**
 * Traduce în română numele, descrierea și pașii unei rețete care nu pare în
 * română (.tasks/012). Dacă nu merge (fără internet, limita zilnică, eroare),
 * rămâne originalul: importul continuă oricum.
 */
export async function translateDraft(draft: RecipeDraft, translate: Translate): Promise<{ draft: RecipeDraft; translation?: "done" | "failed" }> {
  if (!looksForeign(draft)) return { draft };
  // Observațiile („cut into 1-inch pieces”) se traduc și ele; ingredientele rămân în engleză, pentru dicționar.
  const notes = draft.ingredients.map((line) => parseIngredientLine(line).note ?? "");
  try {
    // Peste limita serverului (100) observațiile nu se trimit; rămân cele originale.
    const r = await translate({ name: draft.name, description: draft.description, steps: draft.steps, ...(notes.some(Boolean) && notes.length <= 100 ? { notes } : {}) }, guessLanguage([draft.name, draft.description, ...draft.steps].join(" ")));
    const text = (v: unknown): v is string => typeof v === "string";
    const steps = Array.isArray(r?.steps) && r.steps.length === draft.steps.length && r.steps.every((s, i) => text(s) && (s.trim() !== "" || draft.steps[i].trim() === ""));
    if (r && text(r.name) && r.name.trim() && text(r.description) && steps) {
      const translatedNotes = Array.isArray(r.notes) && r.notes.length === notes.length && r.notes.every(text) ? r.notes.map((n) => clip(n.trim(), 200)) : undefined;
      return {
        draft: { ...draft, name: clip(r.name, 120), description: clip(r.description, 1000), steps: r.steps.map((s) => clip(s, 1500)), ...(translatedNotes ? { ingredient_notes: translatedNotes } : {}) },
        translation: "done",
      };
    }
  } catch {
    // fără internet sau limita zilnică: rămâne originalul
  }
  return { draft, translation: "failed" };
}

const clip = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…");

/** Citește fiecare rând de ingredient (unitățile americane devin metrice) și caută produsul în catalogul gospodăriei. */
export async function prepareImport(ctx: AppCtx, draft: RecipeDraft): Promise<PreparedImport> {
  const products = new Map((await visible(ctx.db, "products", ctx.householdId)).map((p) => [p.id, p]));
  // Pentru rețete se propun doar alimente (nu „pastă de dinți” pentru „pastă de ardei”).
  const nonFood = new Set((await visible(ctx.db, "product_categories", ctx.householdId)).filter((c) => !c.is_food).map((c) => c.id));
  const isFood = (id: string) => !nonFood.has(products.get(id)?.category_id ?? "");
  const matches = matchIngredients(draft.ingredients.map(parseIngredientLine), await productSearchIndex(ctx), 5, englishIngredient);
  const ingredients = matches.map(({ ingredient: i, product_id, candidates }, k) => ({
    text: i.text,
    name: i.name,
    product_id: product_id && products.has(product_id) && isFood(product_id) ? product_id : null,
    quantity: i.quantity,
    // Un număr fără unitate („1 ceapă”) înseamnă bucăți.
    unit: i.unit ?? (i.quantity != null ? "buc" : null),
    // Observația tradusă, dacă e; lungimile și măsurile americane, în metric.
    note: (() => {
      const note = draft.ingredient_notes?.[k]?.trim() || i.note;
      return note ? metricText(note) : null;
    })(),
    optional: i.optional,
    candidates: candidates.flatMap((id) => {
      const p = products.get(id);
      return p && isFood(id) ? [{ id: p.id, name: p.name }] : [];
    }),
  }));
  // Temperaturile și lungimile din rețetele americane, în metric (.tasks/011).
  return { draft: { ...draft, description: metricText(draft.description), steps: draft.steps.map(metricText) }, ingredients };
}

/** Ciorna din textul lipit (descrierea de pe Instagram, TikTok, Facebook). */
export function draftFromPastedText(text: string): RecipeDraft {
  const draft = draftFromText(text);
  if (!draft) throw new UserError("Nu am găsit o rețetă în text. Pune numele pe primul rând, apoi ingredientele și pașii.");
  return draft;
}

export type ImportErrorCode = "bad_request" | "unauthorized" | "rate_limited" | "unavailable" | "invalid_url" | "blocked_address" | "fetch_failed" | "timeout" | "too_large" | "not_html" | "not_image" | "no_recipe";

const PASTE_TEXT = "Copiază textul rețetei de pe pagină și lipește-l la „Text”.";

export const IMPORT_ERROR_MESSAGES: Record<ImportErrorCode, string> = {
  bad_request: "Nu am putut citi linkul. Încearcă din nou.",
  unauthorized: "Conectează-te din nou, apoi încearcă iar.",
  rate_limited: "Ai importat multe rețete în ultima oră. Încearcă din nou mai târziu.",
  unavailable: "Importul rețetelor este temporar indisponibil. Încearcă din nou mai târziu.",
  invalid_url: "Linkul nu e bun. Copiază adresa întreagă a rețetei, care începe cu https://.",
  blocked_address: "Nu pot deschide acest link. Încearcă linkul altei rețete.",
  fetch_failed: "Nu am putut deschide pagina. Verifică linkul și încearcă din nou.",
  timeout: "Pagina se încarcă prea greu. Încearcă din nou puțin mai târziu.",
  too_large: `Pagina e prea mare. ${PASTE_TEXT}`,
  not_html: `Linkul nu duce la o pagină cu rețetă. ${PASTE_TEXT}`,
  // Doar la fotografie (.tasks/013), unde mesajul e IMPORT_PHOTO_ERROR.
  not_image: "Nu am putut deschide pagina. Verifică linkul și încearcă din nou.",
  no_recipe: `Nu găsesc rețeta pe pagină. ${PASTE_TEXT}`,
};

/** Cererea către funcția Edge: corpul JSON → răspunsul serverului. */
export type ImportCall = (body: { url: string } | { image: string }) => Promise<Response>;

export const IMPORT_PHOTO_ERROR = "Nu am putut aduce fotografia. O poți pune din galerie după ce salvezi.";

/**
 * Fotografia rețetei de pe site (.tasks/013), prin funcția Edge: browserul nu
 * poate citi imaginea altui site. Orice eșec dă același mesaj scurt.
 */
export async function photoFromLink(imageUrl: string, call: ImportCall): Promise<Blob> {
  try {
    const res = await call({ image: imageUrl });
    if (res.ok && /^image\//.test(res.headers.get("content-type") ?? "")) return await res.blob();
  } catch {
    // fără internet
  }
  throw new UserError(IMPORT_PHOTO_ERROR);
}

/** Ciorna din pagina unei rețete, prin funcția Edge; erorile devin mesaje pentru om. */
export async function draftFromLink(link: string, call: ImportCall): Promise<RecipeDraft> {
  const url = link.trim();
  if (!/^https:\/\/\S+$/i.test(url)) throw new UserError(IMPORT_ERROR_MESSAGES.invalid_url);
  let res: Response;
  try {
    res = await call({ url });
  } catch {
    throw new UserError("Nu am putut ajunge la server. Verifică internetul și încearcă din nou.");
  }
  const body = (await res.json().catch(() => null)) as { draft?: RecipeDraft; error?: string } | null;
  if (res.ok && body?.draft) return body.draft;
  const code = body?.error as ImportErrorCode | undefined;
  throw new UserError((code && IMPORT_ERROR_MESSAGES[code]) ?? IMPORT_ERROR_MESSAGES.fetch_failed);
}

export const RECIPE_PHOTO_MAX_COUNT = 4;

export type ReadRecipeErrorCode = "bad_request" | "unauthorized" | "rate_limited" | "too_large" | "no_recipe" | "failed";

export const READ_RECIPE_ERROR_MESSAGES: Record<ReadRecipeErrorCode, string> = {
  bad_request: "Nu am putut trimite fotografiile. Încearcă din nou.",
  unauthorized: "Conectează-te din nou, apoi încearcă iar.",
  rate_limited: "Ai importat multe rețete în ultima oră. Încearcă din nou mai târziu.",
  too_large: "Fotografiile sunt prea mari împreună. Încearcă cu mai puține imagini.",
  no_recipe: "Nu am găsit o rețetă clară în fotografii. Încearcă poze mai clare, bine luminate, cu ingredientele și pașii.",
  failed: "Nu am putut citi fotografiile acum. Verifică internetul și încearcă din nou.",
};

/** Cererea către funcția Edge `read-recipe`. */
export type ReadRecipeCall = (body: { images: { mimeType: "image/jpeg" | "image/png" | "image/webp"; data: string }[] }) => Promise<Response>;

/** Ciorna din 1–4 fotografii ale rețetei, prin funcția Edge `read-recipe`; erorile devin mesaje pentru om. */
export async function draftFromPhotos(
  images: { mimeType: "image/jpeg" | "image/png" | "image/webp"; data: string }[],
  call: ReadRecipeCall,
): Promise<RecipeDraft> {
  if (images.length === 0) throw new UserError("Alege cel puțin o fotografie cu rețeta.");
  if (images.length > RECIPE_PHOTO_MAX_COUNT) throw new UserError("Poți adăuga cel mult 4 fotografii pentru o rețetă.");
  let res: Response;
  try {
    res = await call({ images });
  } catch {
    throw new UserError("Nu am putut ajunge la server. Verifică internetul și încearcă din nou.");
  }
  const body = (await res.json().catch(() => null)) as { draft?: RecipeDraft; error?: string } | null;
  if (res.ok && body?.draft) return body.draft;
  const code = body?.error as ReadRecipeErrorCode | undefined;
  throw new UserError((code && READ_RECIPE_ERROR_MESSAGES[code]) ?? READ_RECIPE_ERROR_MESSAGES.failed);
}

/** Ce s-a primit prin „Partajează” (Android): linkul de citit direct sau textul de pus la „Text”. */
export type SharedImport = { mode: "link"; link: string } | { mode: "text"; text: string } | null;

/**
 * Parametrii primiți prin `share_target` (`url`, `text`, `title`). Aplicațiile
 * pun linkul fie în `url`, fie în `text` (singur sau după titlu): un text care
 * e doar un link (cu titlul paginii) devine link; altfel e textul rețetei.
 */
export function sharedImport(params: { get(name: string): string | null }): SharedImport {
  const url = params.get("url")?.trim() ?? "";
  const text = params.get("text")?.trim() ?? "";
  const title = params.get("title")?.trim() ?? "";
  if (/^https:\/\/\S+$/i.test(url)) return { mode: "link", link: url };
  // Fără punctuația lipită de link („…/ciorba.”, „(https://…)”).
  const links = (text.match(/https:\/\/\S+/gi) ?? []).map((l) => l.replace(/[.,;:!?)\]>"'”»]+$/, ""));
  const rest = links.reduce((t, l) => t.replace(l, ""), text).replace(/[\s.,;:!?()[\]<>"'„”«»|–—-]+/g, " ").trim();
  // Doar linkul, eventual cu titlul paginii: altfel e o descriere, care merge la „Text”.
  if (links.length === 1 && (!rest || rest === title.replace(/[\s.,;:!?()[\]<>"'„”«»|–—-]+/g, " ").trim())) return { mode: "link", link: links[0] };
  if (!text) return null;
  const full = [title && !text.startsWith(title) ? title : "", text].filter(Boolean).join("\n");
  return full ? { mode: "text", text: full } : null;
}
