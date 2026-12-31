/**
 * @jest-environment node
 */
import { LIMITS } from "../../shared/wire";
import { defaultClientIp, dispatch, type AnalyticsContext, type Route } from "../http";
import { resolveNames } from "../schema";
import { createAnalyticsServer, trackEventId } from "../server";
import type { AnalyticsServerConfig } from "../config";
import type { SqlClient } from "../sql";

/** Fails any query, so these tests prove which paths never reach the database. */
const noDb: SqlClient = {
  async query() {
    throw new Error("unexpected query");
  },
  async transaction() {
    throw new Error("unexpected transaction");
  },
};

const BOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const ORIGIN = "https://app.example.com";

function server(over: Partial<AnalyticsServerConfig> = {}) {
  return createAnalyticsServer({ sql: noDb, appId: "test", onError: () => {}, ...over });
}

function post(path: string, body: string, headers: Record<string, string> = {}) {
  return new Request(`https://api.example.com${path}`, { method: "POST", body, headers: { "user-agent": BOT, ...headers } });
}

describe("createAnalyticsServer.handle", () => {
  it("returns null outside the base path", async () => {
    const s = server();
    await expect(s.handle(new Request("https://api.example.com/other"))).resolves.toBeNull();
    await expect(s.handle(new Request("https://api.example.com/analyticsx/e"))).resolves.toBeNull();
    const custom = server({ basePath: "/stats/" });
    expect(custom.basePath).toBe("/stats");
    await expect(custom.handle(new Request("https://api.example.com/analytics/e"))).resolves.toBeNull();
  });

  it("answers 404 for unknown paths under the base path", async () => {
    const response = await server().handle(new Request("https://api.example.com/analytics/nope"));
    expect(response?.status).toBe(404);
  });

  it("accepts a text/plain beacon and stores nothing for a bot", async () => {
    const body = JSON.stringify({ events: [{ id: "5e0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d", name: "x", ts: "" }] });
    const response = await server().handle(post("/analytics/e", body, { "content-type": "text/plain" }));
    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual({ received: 1, inserted: 0, rejected: 0, duplicates: 0 });
  });

  it("answers 400 for a body that is not a batch", async () => {
    expect((await server().handle(post("/analytics/e", "{not json")))?.status).toBe(400);
    expect((await server().handle(post("/analytics/e", JSON.stringify({ events: "x" }))))?.status).toBe(400);
    const tooMany = { events: Array.from({ length: LIMITS.batchMaxEvents + 1 }, () => ({})) };
    expect((await server().handle(post("/analytics/e", JSON.stringify(tooMany))))?.status).toBe(400);
  });

  it("answers 413 on the declared and on the read size", async () => {
    const declared = post("/analytics/e", "{}", { "content-length": String(LIMITS.bodyMaxBytes + 1) });
    expect((await server().handle(declared))?.status).toBe(413);

    const big = "x".repeat(LIMITS.bodyMaxBytes + 1);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(big));
        controller.close();
      },
    });
    const undeclared = new Request("https://api.example.com/analytics/e", {
      method: "POST",
      body: stream,
      // @ts-expect-error `duplex` is required by Node for stream bodies but missing from the DOM types.
      duplex: "half",
    });
    expect(undeclared.headers.get("content-length")).toBeNull();
    expect((await server().handle(undeclared))?.status).toBe(413);
  });

  it("refuses cross-origin posts unless the origin is allowed", async () => {
    const body = JSON.stringify({ events: [] });
    const refused = await server().handle(post("/analytics/e", body, { origin: ORIGIN }));
    expect(refused?.status).toBe(403);

    const sameOrigin = await server().handle(post("/analytics/e", body, { origin: "https://api.example.com" }));
    expect(sameOrigin?.status).toBe(200);

    const listed = await server({ allowedOrigins: [ORIGIN] }).handle(post("/analytics/e", body, { origin: ORIGIN }));
    expect(listed?.status).toBe(200);
    expect(listed?.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(listed?.headers.get("access-control-allow-credentials")).toBe("true");

    const any = await server({ allowedOrigins: "*" }).handle(post("/analytics/e", body, { origin: ORIGIN }));
    expect(any?.headers.get("access-control-allow-origin")).toBe("*");
    expect(any?.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("never identifies a user on a request only \"*\" let in", async () => {
    // A browser sends the victim's cookies on a simple cross-origin POST, so
    // asking the host who this is would let any site write as that user.
    const body = JSON.stringify({ events: [] });
    const resolveUserId = jest.fn(() => "victim");

    await server({ allowedOrigins: "*", resolveUserId }).handle(post("/analytics/e", body, { origin: ORIGIN }));
    expect(resolveUserId).not.toHaveBeenCalled();

    await server({ allowedOrigins: [ORIGIN], resolveUserId }).handle(post("/analytics/e", body, { origin: ORIGIN }));
    await server({ allowedOrigins: "*", resolveUserId }).handle(post("/analytics/e", body, { origin: "https://api.example.com" }));
    await server({ allowedOrigins: "*", resolveUserId }).handle(post("/analytics/e", body));
    expect(resolveUserId).toHaveBeenCalledTimes(3);
  });

  it("answers CORS preflight per allowedOrigins", async () => {
    const preflight = (s: ReturnType<typeof server>) =>
      s.handle(
        new Request("https://api.example.com/analytics/e", {
          method: "OPTIONS",
          headers: { origin: ORIGIN, "access-control-request-method": "POST" },
        }),
      );
    const allowed = await preflight(server({ allowedOrigins: [ORIGIN] }));
    expect(allowed?.status).toBe(204);
    expect(allowed?.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(allowed?.headers.get("access-control-allow-methods")).toContain("POST");

    const closed = await preflight(server());
    expect(closed?.status).toBe(204);
    expect(closed?.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers 500 and reports instead of throwing", async () => {
    const onError = jest.fn();
    const s = createAnalyticsServer({
      sql: noDb,
      appId: "test",
      onError,
      resolveUserId: () => null,
    });
    const body = JSON.stringify({
      events: [{ id: "5e0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d", name: "x", ts: new Date().toISOString() }],
    });
    const response = await s.handle(post("/analytics/e", body, { "user-agent": "Mozilla/5.0 (Macintosh)" }));
    expect(response?.status).toBe(500);
    expect(onError).toHaveBeenCalledWith(expect.any(Error), "POST /analytics/e");
  });

  it("serves tracked links only when configured", async () => {
    const request = () => new Request("https://api.example.com/analytics/go/tiktok", { method: "HEAD" });
    expect((await server().handle(request()))?.status).toBe(404);
    const withLinks = server({ links: { web: "https://example.com/" } });
    const response = await withLinks.handle(request());
    expect(response?.status).toBe(302);
    expect(response?.headers.get("location")).toMatch(/^https:\/\/example\.com\/\?utm_source=tiktok/);
    expect((await withLinks.handle(new Request("https://api.example.com/analytics/go/Bad!", { method: "HEAD" })))?.status).toBe(404);
  });

  it("rejects an invalid appId", () => {
    expect(() => createAnalyticsServer({ sql: noDb, appId: "" })).toThrow(/invalid appId/);
  });
});

describe("lazy sql", () => {
  const event = () =>
    JSON.stringify({ events: [{ id: "5e0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d", name: "x", ts: new Date().toISOString() }] });
  const human = { "user-agent": "Mozilla/5.0 (Macintosh)" };

  it("calls the function on first database use only, then keeps the client", async () => {
    const queries: string[] = [];
    const client: SqlClient = {
      async query<T>(text: string): Promise<T[]> {
        queries.push(text);
        return [];
      },
      async transaction<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T> {
        return fn(client);
      },
    };
    const factory = jest.fn(() => client);
    const s = createAnalyticsServer({ sql: factory, appId: "test", onError: () => {}, isAdmin: () => true });
    expect(factory).not.toHaveBeenCalled();
    // Routes that never reach the database leave it uncalled.
    await s.handle(new Request("https://api.example.com/analytics/e", { method: "OPTIONS" }));
    await s.handle(new Request("https://api.example.com/analytics/assets/dashboard.css"));
    await s.handle(post("/analytics/e", event()));
    expect(factory).not.toHaveBeenCalled();

    await s.track({ name: "first" });
    await s.track({ name: "second" });
    await s.status();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(queries.length).toBeGreaterThan(2);
  });

  it("surfaces a throw like a failed query and tries again on the next use", async () => {
    const onError = jest.fn();
    const factory = jest.fn((): SqlClient => {
      throw new Error("DATABASE_URL is not set");
    });
    const s = createAnalyticsServer({ sql: factory, appId: "test", onError });
    const response = await s.handle(post("/analytics/e", event(), human));
    expect(response?.status).toBe(500);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "DATABASE_URL is not set" }), "POST /analytics/e");
    await expect(s.track({ name: "x" })).rejects.toThrow("DATABASE_URL is not set");
    await expect(s.identify("u1")).rejects.toThrow("DATABASE_URL is not set");
    await expect(
      s.recordRevenueEvents([{ userId: null, provider: "p", eventType: "purchased", providerEventId: "e", occurredAt: 0 }]),
    ).rejects.toThrow("DATABASE_URL is not set");
    await expect(s.install()).rejects.toThrow("DATABASE_URL is not set");
    expect(factory).toHaveBeenCalledTimes(5);
  });

  it("refuses a function that returns no SqlClient, and a bare driver client", async () => {
    const s = createAnalyticsServer({ sql: (() => ({})) as unknown as () => SqlClient, appId: "test", onError: () => {} });
    await expect(s.status()).rejects.toThrow(/wrap the driver with fromPostgresJs/);
    const bare = Object.assign(() => {}, { unsafe: () => {} }) as unknown as () => SqlClient;
    expect(() => createAnalyticsServer({ sql: bare, appId: "test" })).toThrow(/wrap it with fromPostgresJs/);
  });
});

describe("defaultClientIp", () => {
  const ip = (headers: Record<string, string>) => defaultClientIp(new Request("https://x.test/", { headers }));

  it("prefers cf-connecting-ip, then the first x-forwarded-for hop, then x-real-ip", () => {
    expect(ip({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.1, 10.0.0.1", "x-real-ip": "10.0.0.2" })).toBe(
      "203.0.113.9",
    );
    expect(ip({ "x-forwarded-for": " 198.51.100.1 , 10.0.0.1", "x-real-ip": "10.0.0.2" })).toBe("198.51.100.1");
    expect(ip({ "x-real-ip": " 10.0.0.2 " })).toBe("10.0.0.2");
    expect(ip({ "cf-connecting-ip": " ", "x-real-ip": "10.0.0.2" })).toBe("10.0.0.2");
    expect(ip({})).toBeNull();
  });
});

describe("track ids", () => {
  const UUID_V8 = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("keeps a UUID and maps any other id to a stable version 8 UUID per app and event", () => {
    expect(trackEventId("app", "renewed", "5E0B1C2D-3E4F-4A5B-8C6D-7E8F9A0B1C2D")).toBe("5e0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d");
    const id = trackEventId("app", "renewed", "evt_1MqB2c");
    expect(id).toMatch(UUID_V8);
    expect(trackEventId("app", "renewed", "evt_1MqB2c")).toBe(id);
    expect(trackEventId("other", "renewed", "evt_1MqB2c")).not.toBe(id);
    expect(trackEventId("app", "refunded", "evt_1MqB2c")).not.toBe(id);
    expect(trackEventId("app", "renewed", "")).toBeNull();
    expect(trackEventId("app", "renewed", 42)).toBeNull();
  });

  it("reports every refused event to onError with the reason", async () => {
    const onError = jest.fn();
    const client: SqlClient = {
      async query<T>(_text: string, params: readonly unknown[] = []): Promise<T[]> {
        return (JSON.parse(String(params[2])) as { id: string }[]).map((row) => ({ id: row.id })) as T[];
      },
      async transaction<T>(fn: (tx: SqlClient) => Promise<T>): Promise<T> {
        return fn(client);
      },
    };
    const s = createAnalyticsServer({ sql: client, appId: "test", onError });
    const result = await s.track([
      { name: "invoice_paid", id: "in_1Nv0" },
      { name: "Bad Name" },
      { name: "x", id: "" },
      { name: "x", userId: "" },
      { name: "x", anonymousId: "has spaces" },
      { name: "x", props: [] as unknown as Record<string, unknown> },
    ]);
    expect(result).toEqual({ received: 6, inserted: 1, rejected: 5, duplicates: 0 });
    expect(onError.mock.calls.map(([error, where]) => [(error as Error).message, where])).toEqual([
      ['expo-analytics: track refused event "Bad Name": invalid name', "track"],
      ['expo-analytics: track refused event "x": invalid id (a non-empty string)', "track"],
      ['expo-analytics: track refused event "x": invalid userId', "track"],
      ['expo-analytics: track refused event "x": invalid anonymousId', "track"],
      ['expo-analytics: track refused event "x": invalid props', "track"],
    ]);
  });
});

describe("dispatch", () => {
  const adminRoute: Route = {
    method: "GET",
    pattern: "/admin/:thing",
    access: "admin",
    handler: async (_ctx, { params }) => new Response(params.thing),
  };

  function context(isAdmin?: AnalyticsServerConfig["isAdmin"]): AnalyticsContext {
    return {
      config: { sql: noDb, appId: "test", isAdmin },
      clientEvents: null,
      names: resolveNames(),
      sql: noDb,
      appId: "test",
      now: () => new Date(),
      reportError: () => {},
    };
  }

  const request = new Request("https://api.example.com/analytics/admin/widgets");

  it("answers 404 to non-admins, by default and when isAdmin says no", async () => {
    expect((await dispatch(context(), [adminRoute], "/analytics", request))?.status).toBe(404);
    expect((await dispatch(context(() => false), [adminRoute], "/analytics", request))?.status).toBe(404);
  });

  it("stays closed and reports when the admin check throws", async () => {
    const reportError = jest.fn();
    const ctx = {
      ...context(() => {
        throw new Error("session store down");
      }),
      reportError,
    };
    expect((await dispatch(ctx, [adminRoute], "/analytics", request))?.status).toBe(404);
    expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: "session store down" }), "isAdmin");
  });

  it("requires the admin check to return exactly true", async () => {
    const truthy = context((() => "yes") as unknown as AnalyticsServerConfig["isAdmin"]);
    expect((await dispatch(truthy, [adminRoute], "/analytics", request))?.status).toBe(404);
  });

  it("runs admin routes for admins with decoded params", async () => {
    const response = await dispatch(context(async () => true), [adminRoute], "/analytics", request);
    expect(response?.status).toBe(200);
    await expect(response?.text()).resolves.toBe("widgets");
  });
});
