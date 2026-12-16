// Funcția Edge `import-recipe`: logica aplicației este generată în core.js.
// Descărcările externe folosesc conexiuni TCP către IP-uri DNS verificate și
// TLS cu hostname-ul original; nu există fallback la fetch direct.
// @ts-expect-error Deno requires an explicit .ts extension; the app tsconfig intentionally disallows TS-extension imports.
import { createPinnedFetch } from "./pinned-fetch.ts";
// @ts-expect-error Deno requires an explicit .ts extension; the app tsconfig intentionally disallows TS-extension imports.
import { withHtmlRecipeFallback } from "./html-fallback.ts";
import { isPublicAddress, handleImportRequest, quotaViaRest } from "./core.js";
type RuntimeConnection = {
  rid: number;
  read(buffer: Uint8Array): Promise<number | null>;
  write(buffer: Uint8Array): Promise<number>;
  close(): void;
  localAddr: { hostname: string; port: number };
  remoteAddr: { hostname: string; port: number };
};

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
  resolveDns(host: string, type: "A" | "AAAA"): Promise<string[]>;
  connect(options: { hostname: string; port: number; transport: "tcp" }): Promise<RuntimeConnection>;
  startTls(connection: RuntimeConnection, options: { hostname: string }): Promise<RuntimeConnection>;
  env: { get(name: string): string | undefined };
};

async function resolveHost(host: string): Promise<string[]> {
  const found = await Promise.allSettled([Deno.resolveDns(host, "A"), Deno.resolveDns(host, "AAAA")]);
  return found.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}

const takeQuota = quotaViaRest(fetch, Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "");
const pinnedTransport = createPinnedFetch({
  resolveDns: (host, type) => Deno.resolveDns(host, type),
  connect: (options) => Deno.connect(options),
  startTls: (connection, options) => Deno.startTls(connection, options),
}, isPublicAddress, (event) => {
  // Log only the upstream hostname and transport stage; never log URL paths, query strings, or recipe content.
  console.warn("[import-recipe] upstream transport failure", event);
});

const pinnedFetch = withHtmlRecipeFallback(pinnedTransport);

Deno.serve((req) => handleImportRequest(req, {
  fetch: pinnedFetch,
  resolveHost,
  takeQuota,
}));
