import { describe, expect, it, vi } from "vitest";
import { isPublicAddress } from "./import-recipe";
import { createPinnedFetch, type PinnedConnection, type PinnedRuntime } from "../../../supabase/functions/import-recipe/pinned-fetch";

function fakeConnection(response: string, remoteIp = "93.184.215.14") {
  const bytes = new TextEncoder().encode(response);
  let readAt = 0;
  let requestBytes = "";
  const conn: PinnedConnection = {
    rid: 1,
    localAddr: { hostname: "10.0.0.2", port: 443 },
    remoteAddr: { hostname: remoteIp, port: 443 },
    async read(buffer) {
      if (readAt >= bytes.length) return null;
      const count = Math.min(buffer.length, bytes.length - readAt);
      buffer.set(bytes.subarray(readAt, readAt + count));
      readAt += count;
      return count;
    },
    async write(buffer) {
      requestBytes += new TextDecoder().decode(buffer);
      return buffer.length;
    },
    close() {},
  };
  return { conn, getRequest: () => requestBytes };
}

function runtimeFor(response: string, dns: Record<string, string[]> = { A: ["93.184.215.14"], AAAA: [] }) {
  const fake = fakeConnection(response);
  const connect = vi.fn(async (options: { hostname: string; port: number; transport: "tcp" }) => {
    expect(options).toMatchObject({ port: 443, transport: "tcp" });
    return fake.conn;
  });
  const startTls = vi.fn(async (connection: PinnedConnection, options: { hostname: string }) => {
    expect(connection).toBe(fake.conn);
    expect(options.hostname).toBe("example.com");
    return connection;
  });
  const runtime: PinnedRuntime = {
    resolveDns: vi.fn(async (_host, type) => dns[type]),
    connect,
    startTls,
  };
  return { runtime, fake, connect, startTls };
}

describe("createPinnedFetch", () => {
  it("pins TCP to the DNS IP and validates TLS against the original hostname", async () => {
    const { runtime, fake, connect, startTls } = runtimeFor(
      "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello",
    );
    const fetchPinned = createPinnedFetch(runtime, isPublicAddress);
    const response = await fetchPinned("https://example.com/recipe?a=1", {
      redirect: "manual",
      headers: { accept: "text/html" },
    });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("hello");
    expect(connect).toHaveBeenCalledWith({ hostname: "93.184.215.14", port: 443, transport: "tcp" });
    expect(startTls).toHaveBeenCalledWith(fake.conn, { hostname: "example.com" });
    expect(fake.getRequest()).toContain("GET /recipe?a=1 HTTP/1.1");
    expect(fake.getRequest()).toContain("host: example.com");
    expect(fake.getRequest()).toContain("connection: close");
    expect(fake.getRequest()).toContain("accept-encoding: identity");
  });

  it("rejects a mixed public/private DNS answer before opening a socket", async () => {
    const { runtime, connect } = runtimeFor("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n", {
      A: ["93.184.215.14"],
      AAAA: ["fd00::1"],
    });
    const fetchPinned = createPinnedFetch(runtime, isPublicAddress);
    await expect(fetchPinned("https://example.com/recipe", { redirect: "manual" })).rejects.toThrow("Blocked destination");
    expect(connect).not.toHaveBeenCalled();
  });

  it("does not follow redirects inside the transport", async () => {
    const { runtime } = runtimeFor(
      "HTTP/1.1 302 Found\r\nLocation: https://other.example/recipe\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
    );
    const response = await createPinnedFetch(runtime, isPublicAddress)("https://example.com/recipe", { redirect: "manual" });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://other.example/recipe");
  });

  it("rejects a peer address different from the pinned DNS address", async () => {
    const fake = fakeConnection("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n", "93.184.215.15");
    const runtime: PinnedRuntime = {
      resolveDns: async (_host, type) => type === "A" ? ["93.184.215.14"] : [],
      connect: async () => fake.conn,
      startTls: async (connection) => connection,
    };
    await expect(createPinnedFetch(runtime, isPublicAddress)("https://example.com/", { redirect: "manual" }))
      .rejects.toThrow("Connected peer does not match pinned IP");
  });

  it("rejects non-HTTPS, non-standard ports, and automatic redirects", async () => {
    const { runtime, connect } = runtimeFor("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
    const fetchPinned = createPinnedFetch(runtime, isPublicAddress);
    await expect(fetchPinned("http://example.com/", { redirect: "manual" })).rejects.toThrow("HTTPS");
    await expect(fetchPinned("https://example.com:8443/", { redirect: "manual" })).rejects.toThrow("HTTPS");
    await expect(fetchPinned("https://example.com/", { redirect: "follow" })).rejects.toThrow("Automatic redirects");
    expect(connect).not.toHaveBeenCalled();
  });

  it("honours an already-aborted signal before DNS or network access", async () => {
    const { runtime, connect } = runtimeFor("HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n");
    const controller = new AbortController();
    controller.abort();
    await expect(createPinnedFetch(runtime, isPublicAddress)("https://example.com/", {
      redirect: "manual",
      signal: controller.signal,
    })).rejects.toThrow("Aborted");
    expect(connect).not.toHaveBeenCalled();
  });
  it("reports the failed transport stage without changing the fetch result", async () => {
    const diagnostic = vi.fn();
    const runtime: PinnedRuntime = {
      resolveDns: vi.fn(async () => { throw new Error("DNS unavailable"); }),
      connect: vi.fn(),
      startTls: vi.fn(),
    };
    await expect(createPinnedFetch(runtime, isPublicAddress, diagnostic)("https://example.com/recipe", { redirect: "manual" }))
      .rejects.toThrow("DNS resolution failed");
    expect(diagnostic).toHaveBeenCalledWith({
      host: "example.com",
      stage: "dns",
      error: "TypeError: DNS resolution failed",
    });
  });

});
