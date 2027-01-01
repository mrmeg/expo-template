/** @jest-environment node */
import type { EffectMeta, OpsAdapter } from "@mrmeg/ops/server";
import { appleEffects, createApnsAuthToken, type ApnsCredentials, type ApnsRequest } from "./apns";
import { tableNames } from "./install";

async function testKey() {
  const key = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const der = await crypto.subtle.exportKey("pkcs8", key.privateKey);
  const credentials: ApnsCredentials = {
    keyId: "KEYTEST",
    teamId: "TEAMTEST",
    bundleId: "com.example.test",
    keyP8: `-----BEGIN PRIVATE KEY-----\\n${Buffer.from(der).toString("base64")}\\n-----END PRIVATE KEY-----`,
  };
  return { credentials, publicKey: key.publicKey };
}

test("caches provider JWTs for 50 minutes and signs raw JOSE ES256", async () => {
  const { credentials, publicKey } = await testKey();
  let now = Date.parse("2026-01-02T00:00:00Z");
  const token = createApnsAuthToken(credentials, () => new Date(now));
  const [value, concurrent] = await Promise.all([token(), token()]);
  expect(value).toBe(concurrent);
  const [head, body, encoded] = value.split(".") as [string, string, string];
  expect(JSON.parse(Buffer.from(head, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEYTEST" });
  expect(JSON.parse(Buffer.from(body, "base64url").toString())).toEqual({ iss: "TEAMTEST", iat: now / 1000 });
  const signature = Buffer.from(encoded, "base64url");
  expect(signature).toHaveLength(64);
  expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, signature, Buffer.from(`${head}.${body}`))).toBe(true);
  now += 49 * 60_000;
  expect(await token()).toBe(value);
  now += 60_000;
  expect(await token()).not.toBe(value);
});

test("uses distinct Live Activity and widget topics and falls back after BadDeviceToken", async () => {
  const { credentials } = await testKey();
  const requests: ApnsRequest[] = [];
  const query = jest.fn<Promise<{ id: string }[]>, [string]>(async () => [{ id: "00000000-0000-4000-8000-000000000001" }]);
  const adapter: OpsAdapter<null> = {
    transaction: async (_mode, fn) => fn({ db: null, query: async <Row>(sql: string) => await query(sql) as Row[] }),
  };
  const apple = appleEffects(adapter, tableNames(), {
    credentials,
    now: () => new Date(0),
    transport: async (request) => {
      requests.push(request);
      return requests.length === 1 ? { status: 400, reason: "BadDeviceToken" } : { status: 200 };
    },
  });
  const target = { token: "a".repeat(64), to: "alice", environment: "production" } as const;
  const meta: EffectMeta = { id: "demo", attempt: 1, enqueue: () => { throw new Error("unexpected enqueue"); } };
  await apple.liveActivity.start.handler({
    ...target, contentState: { progress: 1 }, attributesType: "ExampleAttributes",
    attributes: { id: "example" }, alert: { title: "Start", body: "Start" },
  }, meta);
  await apple.liveActivity.update.handler({ ...target, contentState: {}, staleDate: 10 }, meta);
  await apple.liveActivity.end.handler({ ...target, contentState: {}, dismissalDate: 20 }, meta);
  await apple.widgets.reload.handler(target, meta);
  expect(requests.map(({ origin }) => origin)).toEqual([
    "https://api.push.apple.com", "https://api.sandbox.push.apple.com", ...Array(3).fill("https://api.push.apple.com"),
  ]);
  expect(requests[0]?.headers).toMatchObject({ "apns-push-type": "liveactivity", "apns-topic": "com.example.test.push-type.liveactivity" });
  expect(requests[4]?.headers).toMatchObject({ "apns-push-type": "widgets", "apns-topic": "com.example.test.push-type.widgets" });
  const bodies = requests.map(({ body }) => JSON.parse(body));
  expect(bodies[0]).toMatchObject({ aps: { event: "start", timestamp: 0, "content-state": { progress: 1 } } });
  expect(bodies[2]).toMatchObject({ aps: { event: "update", "stale-date": 10 } });
  expect(bodies[3]).toMatchObject({ aps: { event: "end", "dismissal-date": 20 } });
  expect(bodies[4]).toEqual({ aps: { "content-changed": true } });
});

test("a dead token is removed although the key cannot ask the other environment", async () => {
  const { credentials } = await testKey();
  const queries: string[] = [];
  let open = 0;
  const adapter: OpsAdapter<null> = {
    transaction: async (_mode, fn) => {
      open += 1;
      const result = await fn({ db: null, query: async <Row>(sql: string) => {
        queries.push(sql);
        return [{ id: "1", generation: "2" }] as Row[];
      } });
      open -= 1;
      return result;
    },
  };
  const answers = ["BadDeviceToken", "BadEnvironmentKeyIdInToken"];
  const apple = appleEffects(adapter, tableNames(), {
    credentials,
    transport: async () => {
      expect(open).toBe(0);
      return { status: 400, reason: answers.shift() };
    },
  });
  const meta: EffectMeta = { id: "demo", attempt: 1, enqueue: () => "" };
  await expect(apple.widgets.reload.handler({ token: "a".repeat(64), to: "alice", environment: "production" }, meta))
    .rejects.toThrow("BadDeviceToken");
  expect(queries.at(-1)).toMatch(/^delete from/);
});

test("a phone that changes hands while Apple's first host answers is not asked about on the second", async () => {
  const { credentials } = await testKey();
  let owner = "alice";
  const adapter: OpsAdapter<null> = {
    transaction: async (_mode, fn) => fn({ db: null, query: async <Row>(_sql: string, params?: readonly unknown[]) =>
      (params?.[0] === owner ? [{ id: "1", generation: "2", revision: 3 }] : []) as Row[] }),
  };
  const transport = jest.fn(async () => {
    owner = "bob";
    return { status: 400, reason: "BadDeviceToken" };
  });
  const apple = appleEffects(adapter, tableNames(), { credentials, transport });
  await apple.widgets.reload.handler({ token: "a".repeat(64), to: "alice", environment: "production" }, { id: "demo", attempt: 1, enqueue: () => "" });
  expect(transport).toHaveBeenCalledTimes(1);
});

test("the first host's answer does not remove a registration made after it", async () => {
  const { credentials } = await testKey();
  let revision = 3;
  const deleted: unknown[][] = [];
  const adapter: OpsAdapter<null> = {
    transaction: async (_mode, fn) => fn({ db: null, query: async <Row>(sql: string, params?: readonly unknown[]) => {
      if (sql.startsWith("delete")) deleted.push([...params!]);
      return [{ id: "1", generation: "2", revision }] as Row[];
    } }),
  };
  const send = (second: string) => {
    revision = 3;
    const answers = ["BadDeviceToken", second];
    return appleEffects(adapter, tableNames(), {
      credentials,
      transport: async () => {
        revision = 4;
        return { status: 400, reason: answers.shift() };
      },
    }).widgets.reload.handler({ token: "a".repeat(64), to: "alice", environment: "production" }, { id: "demo", attempt: 1, enqueue: () => "" });
  };
  await expect(send("BadEnvironmentKeyIdInToken")).rejects.toThrow("BadDeviceToken");
  await expect(send("BadDeviceToken")).rejects.toThrow("BadDeviceToken");
  expect(deleted).toEqual([["1", "2", 3], ["1", "2", 4]]);
});
