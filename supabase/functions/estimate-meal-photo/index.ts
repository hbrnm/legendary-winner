import { handleEstimateMealPhotoRequest } from "./core.js";

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

Deno.serve((req) =>
  handleEstimateMealPhotoRequest(req, {
    fetchImpl: fetch,
    apiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
    model: Deno.env.get("GEMINI_MODEL") || undefined,
  }),
);
