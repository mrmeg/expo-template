/**
 * Two signed-in users against every media route: neither reaches the other's
 * files, and a refused request never reaches storage.
 */
import { setTokenVerifier } from "@/server/api/shared/auth";

const mockVerify = jest.fn(async (token: string) => ({ userId: token, email: null }));
jest.mock("@/server/api/shared/authBootstrap", () => ({ ensureAuthBootstrapped: () => {} }));

const fetchMock = jest.fn<Promise<Response>, [Request]>();
const originalFetch = global.fetch;
const ENV = {
  R2_BUCKET: "test-bucket",
  R2_JURISDICTION_SPECIFIC_URL: "https://r2.example/test",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
};
const saved = { ...process.env };

const listXml = (...keys: string[]) =>
  `<ListBucketResult>${keys.map((key) => `<Contents><Key>${key}</Key><Size>1</Size></Contents>`).join("")}</ListBucketResult>`;

function call(user: string, action: string, options: { query?: string; body?: unknown; method?: string } = {}) {
  const method = options.method ?? (options.body ? "POST" : "GET");
  const request = new Request(`http://localhost/api/media/${action}${options.query ?? ""}`, {
    method,
    headers: { authorization: `Bearer ${user}`, "content-type": "application/json" },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  return require("../[action]+api")[method](request, { action }) as Promise<Response>;
}

beforeAll(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = originalFetch;
  process.env = saved;
});
beforeEach(() => {
  Object.assign(process.env, ENV);
  delete process.env.EXPO_TEMPLATE_ALLOW_PUBLIC_MEDIA;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
  setTokenVerifier({ verify: mockVerify });
});
afterEach(() => setTokenVerifier(null));

describe("media ownership", () => {
  it.each([
    ["another user's file", "uploads/user_2/a.jpg"],
    ["a user whose id starts with the caller's", "uploads/user_12/a.jpg"],
    ["a file from before ownership", "uploads/a.jpg"],
    ["the caller's bare directory", "uploads/user_1"],
    ["the caller's id deeper in someone else's directory", "uploads/user_2/user_1/a.jpg"],
    ["another user's avatar", "users/avatars/user_2/a.jpg"],
  ])("refuses to read or delete %s", async (_what, key) => {
    const attempts = [
      await call("user_1", "getSignedUrls", { body: { keys: [key] } }),
      await call("user_1", "getSignedUrls", { body: { keys: ["uploads/user_1/mine.jpg", key] } }),
      await call("user_1", "delete", { method: "DELETE", query: `?key=${key}` }),
      await call("user_1", "delete", { body: { keys: ["uploads/user_1/mine.jpg", key] } }),
    ];
    expect(attempts.map((response) => response.status)).toEqual([403, 403, 403, 403]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses another user's file named through `path`", async () => {
    const response = await call("user_1", "getSignedUrls", { body: { keys: ["a.jpg"], path: "uploads/user_2" } });
    expect(response.status).toBe(403);
  });

  it.each(["uploads/../uploads/user_2/a.jpg", "uploads/user_1/../user_2/a.jpg"])("refuses traversal: %s", async (key) => {
    expect((await call("user_1", "getSignedUrls", { body: { keys: [key] } })).status).toBe(400);
  });

  it("signs the caller's own file", async () => {
    const response = await call("user_1", "getSignedUrls", { body: { keys: ["uploads/user_1/a.jpg"] } });
    expect(response.status).toBe(200);
  });

  it.each([
    ["uploads", undefined, "uploads/user_1/"],
    ["thumbnails", "clip", "thumbnails/user_1/clip."],
  ])("puts an upload to %s in the caller's directory", async (mediaType, customFilename, start) => {
    const body = { mediaType, contentType: "image/jpeg", size: 10, customFilename };
    const response = await call("user_1", "getUploadUrl", { body });
    expect(response.status).toBe(200);
    expect((await response.json()).key.startsWith(start)).toBe(true);
  });

  it("cannot climb out with a custom filename", async () => {
    const body = { mediaType: "thumbnails", contentType: "image/jpeg", size: 10, customFilename: "../user_2/clip" };
    expect((await call("user_1", "getUploadUrl", { body })).status).toBe(400);
  });

  it.each(["?mediaType=uploads", "?prefix=uploads", "?prefix=uploads/user_1"])("lists only the caller's with %s", async (query) => {
    fetchMock.mockResolvedValueOnce(new Response(listXml("uploads/user_1/a.jpg", "uploads/user_12/b.jpg")));
    const response = await call("user_1", "list", { query });
    expect(new URL(fetchMock.mock.calls[0]![0].url).searchParams.get("prefix")).toBe("uploads/user_1/");
    expect((await response.json()).items.map((item: { key: string }) => item.key)).toEqual(["uploads/user_1/a.jpg"]);
  });

  it.each(["?prefix=uploads/user_2", "?prefix=uploads/user_12", "?mediaType=uploads&prefix=uploads/user_2"])(
    "refuses to list %s",
    async (query) => {
      expect((await call("user_1", "list", { query })).status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each(["videos", "uploads", "users/avatars"])("deletes the caller's own thumbnail with a video in %s", async (prefix) => {
    const response = await call("user_1", "delete", { method: "DELETE", query: `?key=${prefix}/user_1/clip.mp4` });
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls.map(([request]) => new URL(request.url).pathname)).toEqual([
      `/test/test-bucket/${prefix}/user_1/clip.mp4`,
      "/test/test-bucket/thumbnails/user_1/clip.jpg",
    ]);
  });

  it.each(["", "..", "a/b", "a.jpg", "x".repeat(129)])("refuses a user id that cannot be a directory: %j", async (id) => {
    mockVerify.mockResolvedValueOnce({ userId: id, email: null });
    expect((await call("token", "list", { query: "?mediaType=uploads" })).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
