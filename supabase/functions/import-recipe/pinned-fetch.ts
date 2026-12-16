/**
 * HTTPS client with DNS pinning for the recipe importer.
 *
 * It resolves A + AAAA, rejects the whole answer set if any address is not
 * globally routable, opens TCP to one of those numeric IPs, then performs TLS
 * with the original hostname (SNI + certificate verification). Redirects are
 * intentionally handled by import-recipe.ts, one hop at a time.
 */
export interface PinnedConnection {
  rid: number;
  read(buffer: Uint8Array): Promise<number | null>;
  write(buffer: Uint8Array): Promise<number>;
  close(): void;
  localAddr: { hostname: string; port: number };
  remoteAddr: { hostname: string; port: number };
}

export type PinnedFetchDiagnostic = { host: string; stage: "dns" | "connect" | "tls" | "peer" | "write" | "read"; ip?: string; error: string };

export interface PinnedRuntime {
  resolveDns(host: string, type: "A" | "AAAA"): Promise<string[]>;
  connect(options: { hostname: string; port: number; transport: "tcp" }): Promise<PinnedConnection>;
  startTls(connection: PinnedConnection, options: { hostname: string }): Promise<PinnedConnection>;
}

const MAX_HEADER_BYTES = 32 * 1024;
const MAX_RESPONSE_BYTES = 5_000_000;
const READ_BUFFER_BYTES = 16 * 1024;

function isIpLiteral(host: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.startsWith("[") && host.endsWith("]");
}

function cleanHost(host: string): string {
  return host.replace(/^\[|\]$/g, "").toLowerCase();
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal | null | undefined, onLate?: (value: T) => void): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      settled = true;
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then((value) => {
      if (settled) { onLate?.(value); return; }
      settled = true;
      cleanup();
      resolve(value);
    }, (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    });
  });
}

async function resolvePublicAddresses(
  host: string,
  runtime: PinnedRuntime,
  isPublicAddress: (ip: string) => boolean,
  signal?: AbortSignal | null,
): Promise<string[]> {
  const literal = cleanHost(host);
  if (isIpLiteral(host)) {
    if (!isPublicAddress(literal)) throw new TypeError("Blocked destination address");
    return [literal];
  }
  const results = await abortable(Promise.allSettled([
    runtime.resolveDns(host, "A"),
    runtime.resolveDns(host, "AAAA"),
  ]), signal);
  const addresses = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const unique = [...new Set(addresses.map(cleanHost))];
  if (!unique.length) throw new TypeError("DNS resolution failed");
  if (!unique.every(isPublicAddress)) throw new TypeError("Blocked destination address");
  return unique;
}

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

function concat(parts: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function decodeChunked(input: Uint8Array): Uint8Array | null {
  const output: Uint8Array[] = [];
  let total = 0;
  let offset = 0;
  while (offset < input.length) {
    const lineEnd = indexOfBytes(input.subarray(offset), new Uint8Array([13, 10]));
    if (lineEnd < 0) return null;
    const line = new TextDecoder().decode(input.subarray(offset, offset + lineEnd)).split(";")[0].trim();
    if (!/^[0-9a-f]+$/i.test(line)) throw new TypeError("Invalid chunked response");
    const size = Number.parseInt(line, 16);
    offset += lineEnd + 2;
    if (size === 0) {
      // Consume optional trailer headers through the final CRLF.
      const trailerEnd = indexOfBytes(input.subarray(offset), new Uint8Array([13, 10, 13, 10]));
      if (trailerEnd >= 0) return concat(output, total);
      if (input[offset] === 13 && input[offset + 1] === 10) return concat(output, total);
      return null;
    }
    if (total + size > MAX_RESPONSE_BYTES) return new Uint8Array(MAX_RESPONSE_BYTES + 1);
    if (offset + size + 2 > input.length) return null;
    if (input[offset + size] !== 13 || input[offset + size + 1] !== 10) throw new TypeError("Invalid chunk terminator");
    const chunk = input.subarray(offset, offset + size);
    output.push(chunk);
    total += size;
    offset += size + 2;
  }
  return null;
}

function parseResponse(raw: Uint8Array): Response {
  const separator = indexOfBytes(raw, new Uint8Array([13, 10, 13, 10]));
  if (separator < 0 || separator > MAX_HEADER_BYTES) throw new TypeError("Invalid or oversized HTTP headers");
  const headerText = new TextDecoder("latin1").decode(raw.subarray(0, separator));
  const lines = headerText.split("\r\n");
  const statusLine = /^HTTP\/1\.[01] (\d{3})(?: (.*))?$/.exec(lines.shift() ?? "");
  if (!statusLine) throw new TypeError("Invalid HTTP status line");
  const status = Number(statusLine[1]);
  if (status < 200 || status > 599) throw new TypeError("Unsupported HTTP status");
  const headers = new Headers();
  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    try { headers.append(name, value); } catch { throw new TypeError("Invalid HTTP header"); }
  }

  const bodyStart = separator + 4;
  const wireBody = raw.subarray(bodyStart);
  const declaredLength = headers.get("content-length");
  if (declaredLength && (!/^\d+$/.test(declaredLength) || !Number.isSafeInteger(Number(declaredLength)))) {
    throw new TypeError("Invalid Content-Length");
  }
  if (declaredLength && Number(declaredLength) > MAX_RESPONSE_BYTES) {
    headers.delete("transfer-encoding");
    headers.set("content-length", String(Number(declaredLength)));
    return new Response(null, { status, headers });
  }
  if (headers.has("content-encoding") && headers.get("content-encoding")?.toLowerCase() !== "identity") {
    throw new TypeError("Compressed upstream responses are not supported");
  }

  let body = wireBody;
  if (status === 204 || status === 304) body = new Uint8Array();
  else if (headers.get("transfer-encoding")?.toLowerCase().includes("chunked")) {
    const decoded = decodeChunked(wireBody);
    if (!decoded) throw new TypeError("Incomplete chunked response");
    body = decoded;
  } else if (declaredLength) {
    const length = Number(declaredLength);
    if (wireBody.length < length) throw new TypeError("Incomplete upstream response");
    body = wireBody.subarray(0, length);
  }
  headers.delete("transfer-encoding");
  headers.delete("connection");
  headers.delete("content-encoding");
  headers.set("content-length", String(body.length));
  if (body.length > MAX_RESPONSE_BYTES) headers.set("content-length", String(body.length));
  const responseBody = new ArrayBuffer(body.length);
  new Uint8Array(responseBody).set(body);
  return new Response(status === 204 || status === 304 ? null : responseBody, { status, headers });
}

async function readHttpResponse(
  tls: PinnedConnection,
  signal: AbortSignal | null | undefined,
): Promise<Response> {
  const parts: Uint8Array[] = [];
  let total = 0;
  let headerFound = false;
  const buffer = new Uint8Array(READ_BUFFER_BYTES);
  const abort = () => { try { tls.close(); } catch { /* already closed */ } };
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  signal?.addEventListener("abort", abort, { once: true });
  try {
    for (;;) {
      const count = await tls.read(buffer);
      if (count === null || count === 0) break;
      const part = buffer.slice(0, count);
      parts.push(part);
      total += count;
      if (!headerFound) {
        const joined = concat(parts, total);
        const split = indexOfBytes(joined, new Uint8Array([13, 10, 13, 10]));
        if (split >= 0) {
          headerFound = true;
          if (split > MAX_HEADER_BYTES) throw new TypeError("HTTP headers too large");
          const text = new TextDecoder("latin1").decode(joined.subarray(0, split));
          const length = /^content-length:\s*(\d+)\s*$/im.exec(text)?.[1];
          if (length && Number(length) > MAX_RESPONSE_BYTES) return parseResponse(joined);
        } else if (total > MAX_HEADER_BYTES) {
          throw new TypeError("HTTP headers too large");
        }
      }
      if (total > MAX_RESPONSE_BYTES + MAX_HEADER_BYTES + 4) {
        const joined = concat(parts, total);
        return parseResponse(joined);
      }
    }
    return parseResponse(concat(parts, total));
  } finally {
    signal?.removeEventListener("abort", abort);
  }
}

export function createPinnedFetch(
  runtime: PinnedRuntime,
  isPublicAddress: (ip: string) => boolean,
  onDiagnostic?: (event: PinnedFetchDiagnostic) => void,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    if (url.protocol !== "https:" || url.port || url.username || url.password) {
      throw new TypeError("Only standard HTTPS destinations are allowed");
    }
    if (request.method !== "GET" || request.body) throw new TypeError("Only bodyless GET requests are allowed");
    if (init?.redirect && init.redirect !== "manual") throw new TypeError("Automatic redirects are disabled");
    const signal = init?.signal ?? request.signal;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    let addresses: string[];
    try {
      addresses = await resolvePublicAddresses(url.hostname, runtime, isPublicAddress, signal);
    } catch (error) {
      onDiagnostic?.({ host: url.hostname, stage: "dns", error: error instanceof Error ? `${error.name}: ${error.message}` : "Unknown error" });
      throw error;
    }
    let lastError: unknown;
    for (const ip of addresses) {
      let stage: PinnedFetchDiagnostic["stage"] = "connect";
      let connection: PinnedConnection | undefined;
      try {
        connection = await abortable(runtime.connect({
          hostname: ip,
          port: 443,
          transport: "tcp",
        }), signal, (lateConnection) => lateConnection.close());
        stage = "tls";
        const tls = await abortable(runtime.startTls(connection, { hostname: url.hostname }), signal, (lateTls) => lateTls.close());
        connection = tls;
        stage = "peer";
        const remote = cleanHost(tls.remoteAddr.hostname);
        if (remote !== cleanHost(ip)) throw new TypeError("Connected peer does not match pinned IP");

        const headers = new Headers(init?.headers ?? request.headers);
        headers.set("host", url.host);
        headers.set("connection", "close");
        headers.set("accept-encoding", "identity");
        if (!headers.has("user-agent")) headers.set("user-agent", "CamaraApp/0.1 (recipe import)");
        const path = url.pathname + url.search;
        const headerLines = [...headers.entries()].map(([name, value]) => name + ": " + value);
        const bytes = new TextEncoder().encode("GET " + path + " HTTP/1.1\r\n" + headerLines.join("\r\n") + "\r\n\r\n");
        stage = "write";
        let offset = 0;
        while (offset < bytes.length) offset += await abortable(tls.write(bytes.subarray(offset)), signal);
        stage = "read";
        return await readHttpResponse(tls, signal);
      } catch (error) {
        lastError = error;
        onDiagnostic?.({ host: url.hostname, stage, ip, error: error instanceof Error ? `${error.name}: ${error.message}` : "Unknown error" });
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      } finally {
        try { connection?.close(); } catch { /* already closed */ }
      }
    }
    throw lastError instanceof Error ? lastError : new TypeError("Unable to connect to pinned destination");
  }) as typeof fetch;
}
