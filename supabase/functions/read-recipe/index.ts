// Funcția Edge `read-recipe`. Toată logica e în core.js, împachetat din
// src/lib/server/read-recipe.ts (npm run build:functions); aici doar legăturile
// cu Deno: rețeaua și limita comună de importuri de rețete prin PostgREST.
// Supabase verifică tokenul (verify_jwt). GEMINI_API_KEY (și, opțional,
// GEMINI_MODEL) sunt secretele comune cu traducerea și bonul; SUPABASE_URL și
// SUPABASE_ANON_KEY le pune Supabase. Fără service_role.

import { geminiRecipeReader, handleRecipePhotoRequest, quotaViaRest } from "./core.js";

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

const read = geminiRecipeReader(fetch, Deno.env.get("GEMINI_API_KEY") ?? "", Deno.env.get("GEMINI_MODEL") || undefined);
const takeQuota = quotaViaRest(fetch, Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", "take_recipe_import_quota");

Deno.serve((req) => handleRecipePhotoRequest(req, { takeQuota, read }));
