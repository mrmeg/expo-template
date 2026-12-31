/**
 * @jest-environment node
 *
 * The `/api/ops` route's handler (`server/ops/http.ts`) and the web loader's
 * in-process read (`server/ops/loader.ts`) over the app's runtime and a real
 * Postgres. The caller comes from the bearer token through the same verifier
 * seam the other routes use (`setTokenVerifier`). Needs
 * TEMPLATE_TEST_DATABASE_URL.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";

import { setTokenVerifier, type TokenVerifier } from "@/server/api/shared/auth";
import { resetClientAddressTrust } from "@/server/http/clientAddress";
import { createHandler, type PeerInfo } from "@/server/http/createHandler";
import { implement } from "@/server/ops/ops";
import { operations } from "@/server/ops/registry";
import { resetAuthBootstrap } from "@/server/api/shared/authBootstrap";
import { tasksBoard } from "@/core/tasks/operations";
import { createOpsRouteHandler } from "@/server/ops/http";
import { loadOperation } from "@/server/ops/loader";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { taskEvents } from "@/server/tasks/effects";
import { alice, describeDb, key, openTestDb, type TestDb } from "@/test/db";

const TOKENS: Record<string, { userId: string; email: string }> = {
  "alice-token": { userId: alice.subject, email: alice.email! },
};

const verifier: TokenVerifier = {
  async verify(token) {
    const user = TOKENS[token];
    if (!user) throw new Error("bad token");
    return { ...user, claims: {} };
  },
};

describeDb("the /api/ops route", () => {
  let db: TestDb;
  let runtime: AppRuntime;
  let handle: (request: Request) => Promise<Response>;

  beforeAll(async () => {
    db = await openTestDb();
    runtime = createAppRuntime(db.adapter, { logger: { info() {}, warn() {}, error() {} } });
    handle = createOpsRouteHandler(() => runtime);
  });
  afterAll(async () => {
    await runtime.idle();
    await db.close();
  });
  beforeEach(async () => {
    await runtime.idle();
    await db.reset();
    resetAuthBootstrap();
    setTokenVerifier(verifier);
    jest.spyOn(taskEvents, "log").mockImplementation(() => {});
  });
  afterEach(() => resetAuthBootstrap());

  const url = (name: string, input?: unknown) =>
    `http://localhost/api/ops/${name}${input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify(input))}`}`;
  const get = (name: string, input: unknown, headers: Record<string, string> = {}) =>
    handle(new Request(url(name, input), { headers }));
  const post = (name: string, body: unknown, headers: Record<string, string> = {}) =>
    handle(
      new Request(url(name), {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    );
  const signedIn = { authorization: "Bearer alice-token" };

  test("a read: 401 signed out (and with a token the verifier rejects), 200 signed in", async () => {
    const anonymous = await get("tasks.board", {});
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toEqual({ error: { code: "unauthenticated", message: "Sign in, then try again." } });
    expect((await get("tasks.board", {}, { authorization: "Bearer forged" })).status).toBe(401);

    const response = await get("tasks.board", {}, signedIn);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      data: { open: { count: 0, tasks: [] }, done: { count: 0, tasks: [] } },
      journalId: null,
    });
  });

  test("a create with an Idempotency-Key, then the same request again: replayed, not added twice", async () => {
    const headers = { ...signedIn, "Idempotency-Key": key("http") };
    const first = await post("tasks.create", { title: "Buy milk" }, headers);
    expect(first.status).toBe(200);
    expect(first.headers.get("idempotent-replayed")).toBeNull();
    const created = await first.json();
    expect(created).toEqual({
      data: { id: expect.any(String), title: "Buy milk", doneAt: null, canEdit: true, version: 1 },
      journalId: expect.any(String),
    });

    const again = await post("tasks.create", { title: "Buy milk" }, headers);
    expect(again.status).toBe(200);
    expect(again.headers.get("idempotent-replayed")).toBe("true");
    expect(await again.json()).toEqual(created);

    const board = await (await get("tasks.board", {}, signedIn)).json();
    expect(board.data.open.count).toBe(1);

    const noKey = await post("tasks.create", { title: "No key" }, signedIn);
    expect(noKey.status).toBe(400);
  });

  test("complete, then undo through the journal route", async () => {
    const created = await (await post("tasks.create", { title: "Undo me" }, { ...signedIn, "Idempotency-Key": key() })).json();
    const completed = await post("tasks.complete", { id: created.data.id }, { ...signedIn, "Idempotency-Key": key() });
    expect(completed.status).toBe(200);
    const { journalId } = await completed.json();

    const undone = await post("_undo", { journalId }, { ...signedIn, "Idempotency-Key": key() });
    expect(undone.status).toBe(200);
    expect((await undone.json()).data).toMatchObject({ id: created.data.id, doneAt: null });

    const missing = await post("tasks.complete", { id: crypto.randomUUID() }, { ...signedIn, "Idempotency-Key": key() });
    expect(missing.status).toBe(422);
    expect((await missing.json()).error).toEqual({ code: "task_not_found", message: "That task no longer exists. Refresh your list." });
  });

  test("app.config answers signed out, and every answer carries the CORS policy for an allowed origin", async () => {
    const response = await get("app.config", {}, { origin: "http://localhost:8081" });
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ flags: {}, minimumVersion: null, updateUrl: null });
    expect(response.headers.get("access-control-allow-origin")).toBe("http://localhost:8081");
    expect(response.headers.get("access-control-expose-headers")).toBe("Idempotent-Replayed, Retry-After");
    expect(response.headers.get("vary")).toContain("Origin");
  });

  describe("rate limits by client address", () => {
    // A test-only operation limited per address, in a registry of its own.
    const ping = defineOperation({
      name: "limits.ping",
      title: "Ping",
      kind: "read",
      openWorld: false,
      access: "public",
      input: z.object({}),
      output: z.object({ ok: z.boolean() }),
      rateLimit: { per: "ip", limit: 2, windowSeconds: 60 },
    });
    let limited: AppRuntime;
    let clientDir: string;
    const peer = (address: string): PeerInfo => ({ requestIP: () => ({ address }) });
    const ping$ = (headers: Record<string, string> = {}) => new Request("http://localhost/api/ops/limits.ping", { headers });

    beforeAll(() => {
      clientDir = mkdtempSync(path.join(tmpdir(), "ops-front-"));
    });
    afterAll(() => rmSync(clientDir, { recursive: true, force: true }));
    beforeEach(() => {
      // A fresh runtime per test, so its in-memory limiter starts empty.
      limited = createAppRuntime(db.adapter, {
        logger: { info() {}, warn() {}, error() {} },
        operations: [...operations, implement(ping, async () => ({ ok: true }))],
      });
    });
    afterEach(() => resetClientAddressTrust());

    test("behind the production server, a per-ip operation is refused after its limit, by the address the server set", async () => {
      const front = createHandler({ clientDir, expoHandler: createOpsRouteHandler(() => limited), env: {}, log: null });
      expect((await front(ping$(), peer("198.51.100.7"))).status).toBe(200);
      expect((await front(ping$(), peer("198.51.100.7"))).status).toBe(200);
      const refused = await front(ping$(), peer("198.51.100.7"));
      expect(refused.status).toBe(429);
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
      expect((await refused.json()).error.code).toBe("rate_limited");
      // Sending your own address header changes nothing: the server replaces it with the peer.
      expect((await front(ping$({ "X-Template-Client-Address": "203.0.113.50" }), peer("198.51.100.7"))).status).toBe(429);
      // Another client has its own budget.
      expect((await front(ping$(), peer("198.51.100.8"))).status).toBe(200);
    });

    test("without the production server in front (Expo's dev server), the header is not trusted and nothing is counted by address", async () => {
      const route = createOpsRouteHandler(() => limited);
      for (let i = 0; i < 4; i += 1) {
        expect((await route(ping$({ "X-Template-Client-Address": "198.51.100.7" }))).status).toBe(200);
      }
    });
  });

  test("the loader's in-process read: the board for a verified caller, unauthenticated for a page request", async () => {
    await post("tasks.create", { title: "Loaded" }, { ...signedIn, "Idempotency-Key": key() });

    const loaded = await loadOperation(new Request("http://localhost/tasks", { headers: signedIn }), tasksBoard, {}, runtime);
    expect(loaded).toEqual({
      status: "ready",
      data: { open: { count: 1, tasks: [expect.objectContaining({ title: "Loaded" })] }, done: { count: 0, tasks: [] } },
    });

    const page = await loadOperation(new Request("http://localhost/tasks", { headers: { cookie: "color-scheme=dark" } }), tasksBoard, {}, runtime);
    expect(page).toEqual({ status: "refused", code: "unauthenticated", message: "Sign in, then try again." });
  });
});
