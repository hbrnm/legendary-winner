import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Doar cheile publice ajung în aplicație. Accesul la date e controlat de RLS.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isCloudConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!isCloudConfigured) throw new Error("Supabase nu este configurat (vezi ENVIRONMENT_VARIABLES.md)");
  client ??= createClient(url!, anonKey!, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
    realtime: { params: { eventsPerSecond: 5 } },
  });
  return client;
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sesiunea a expirat. Intră din nou în cont.");
  return { authorization: `Bearer ${token}`, apikey: anonKey!, "content-type": "application/json" };
}

/** Traducerea în română a unei rețete importate (funcția Edge translate-recipe, Gemini, .tasks/012), cu tokenul sesiunii. */
export async function callTranslateRecipe(body: { recipe: { name: string; description: string; steps: string[] } }): Promise<Response> {
  return fetch(`${url}/functions/v1/translate-recipe`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
    // Puțin peste limita funcției (60 s), ca telefonul să primească răspunsul ei.
    signal: AbortSignal.timeout(70_000),
  });
}

/** Cererea către funcția Edge `import-recipe`, cu tokenul sesiunii (.tasks/009). */
export async function callImportRecipe(body: { url: string } | { image: string }): Promise<Response> {
  return fetch(`${url}/functions/v1/import-recipe`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
}

/** Citirea bonului decupat (funcția Edge read-receipt, Gemini, .tasks/015), cu tokenul sesiunii. */
export async function callReadReceipt(body: { image: { mimeType: "image/jpeg"; data: string } }): Promise<Response> {
  return fetch(`${url}/functions/v1/read-receipt`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
    // Puțin peste limita funcției (90 s), ca telefonul să primească răspunsul ei.
    signal: AbortSignal.timeout(100_000),
  });
}

export async function callLookupNutrition(code: string): Promise<Response> {
  return fetch(`${url}/functions/v1/lookup-nutrition`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ code }),
    signal: AbortSignal.timeout(14_000),
  });
}

export async function callEstimateMealPhoto(body: { image: { mimeType: "image/jpeg"; data: string } }): Promise<Response> {
  return fetch(`${url}/functions/v1/estimate-meal-photo`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
}

export async function callGenerateMenu(body: {
  days: string[];
  slots: string[];
  safeRecipes: Array<{ id: string; name: string; categories: string[] }>;
  expiringProducts: string[];
  pantryProducts: string[];
  preferences: string[];
  servings: number;
}): Promise<Response> {
  return fetch(`${url}/functions/v1/generate-menu`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
}

export async function callAiAssistant(body: unknown): Promise<Response> {
  return fetch(`${url}/functions/v1/ai-assistant`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
}
