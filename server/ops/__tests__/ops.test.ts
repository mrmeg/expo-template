/**
 * @jest-environment node
 *
 * The operations wiring without a database: a blank `.env` must keep the
 * route answering (503 `not_configured`), the loader answering, and nothing
 * throwing at import. The database suites (`*.db.test.ts`) cover the rest.
 */
import { setTokenVerifier } from "@/server/api/shared/auth";
import { resetAuthBootstrap } from "@/server/api/shared/authBootstrap";
import { tasksBoard } from "@/core/tasks/operations";
import { bearerToken, resolveIdentity } from "@/server/ops/identity";
import { createOpsRouteHandler, handleOpsRequest, NOT_CONFIGURED } from "@/server/ops/http";
import { loadOperation } from "@/server/ops/loader";
import { authorize, getOpsRuntime, instrument } from "@/server/ops/runtime";
import * as route from "@/app/api/ops/[...op]+api";

const ENV_KEYS = ["DATABASE_URL", "ALLOWED_ORIGINS"] as const;
const saved: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};

beforeEach(() => {
  for (const name of ENV_KEYS) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
  resetAuthBootstrap();
});
afterEach(() => {
  for (const name of ENV_KEYS) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  resetAuthBootstrap();
});

describe("without DATABASE_URL", () => {
  test("there is no runtime", () => {
    expect(getOpsRuntime({})).toBeNull();
    expect(getOpsRuntime({ DATABASE_URL: "   " })).toBeNull();
  });

  test("the route answers every operation 503 not_configured, with the CORS policy", async () => {
    const response = await route.GET(
      new Request("http://localhost/api/ops/tasks.board?input=%7B%7D", { headers: { origin: "http://localhost:8081" } }),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
    expect(await response.json()).toEqual({ error: NOT_CONFIGURED });

    const write = await route.POST(
      new Request("http://localhost/api/ops/tasks.create", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": "k-1" },
        body: JSON.stringify({ title: "x" }),
      }),
    );
    expect(write.status).toBe(503);
    expect((await write.json()).error.code).toBe("not_configured");
  });

  test("the route answers a preflight with the policy's methods and headers", async () => {
    const response = route.OPTIONS(new Request("http://localhost/api/ops/tasks.create", { headers: { origin: "http://localhost:8081" } }));
    expect(response.status).toBe(200);
    const allowed = response.headers.get("access-control-allow-headers") ?? "";
    for (const header of ["Content-Type", "Authorization", "Idempotency-Key", "X-App-Version", "X-App-Platform"]) {
      expect(allowed).toContain(header);
    }
  });

  test("the loader's read is not_configured, without touching identity", async () => {
    const verify = jest.fn();
    setTokenVerifier({ verify });
    const request = new Request("http://localhost/tasks", { headers: { authorization: "Bearer t" } });
    expect(await loadOperation(request, tasksBoard, {})).toEqual({ status: "not_configured" });
    expect(verify).not.toHaveBeenCalled();
  });

  test("handleOpsRequest is the process's handler", async () => {
    expect((await handleOpsRequest(new Request("http://localhost/api/ops/app.config"))).status).toBe(503);
    expect((await createOpsRouteHandler(() => null)(new Request("http://localhost/api/ops/x.y"))).status).toBe(503);
  });
});

describe("identity", () => {
  const request = (authorization?: string) =>
    new Request("http://localhost/api/ops/tasks.board", { headers: authorization ? { authorization } : {} });

  test("reads only a bearer token", () => {
    expect(bearerToken(request("Bearer abc"))).toBe("abc");
    expect(bearerToken(request("bearer  abc "))).toBe("abc");
    expect(bearerToken(request("Basic abc"))).toBeNull();
    expect(bearerToken(request("Bearer "))).toBeNull();
    expect(bearerToken(request())).toBeNull();
  });

  test("with no auth provider configured every caller is anonymous", async () => {
    expect(await resolveIdentity(request("Bearer abc"))).toBeNull();
  });

  test("a verified token is the caller, with roles from its groups; a rejected one is anonymous", async () => {
    setTokenVerifier({
      async verify(token) {
        if (token !== "good") throw new Error("bad");
        return { userId: "user_1", email: null, claims: { "cognito:groups": ["admin", 7] } };
      },
    });
    expect(await resolveIdentity(request("Bearer good"))).toEqual({ subject: "user_1", email: null, roles: ["admin"] });
    expect(await resolveIdentity(request("Bearer bad"))).toBeNull();
    expect(await resolveIdentity(request())).toBeNull();
  });
});

describe("authorize and instrument", () => {
  const ctx = (roles: string[]) =>
    ({ db: null, identity: { subject: "u", email: null, roles }, caller: { surface: "app" }, operation: tasksBoard, input: {} }) as never;

  test("a role must be among the caller's roles; a tenant is refused until the app checks membership", async () => {
    expect(await authorize(ctx(["admin"]), { role: "admin" })).toBe(true);
    expect(await authorize(ctx([]), { role: "admin" })).toBe(false);
    expect(await authorize(ctx(["admin"]), { tenant: { kind: "team", id: "t1" } })).toBe(false);
    expect(await authorize(ctx([]), {})).toBe(true);
  });

  test("with no Sentry client running, a call runs as is", async () => {
    const run = jest.fn(async () => 42);
    expect(await instrument({ name: "tasks.board", kind: "read", surface: "app" }, run)).toBe(42);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
