/** @jest-environment node */
import { createWellKnownHandler } from "./links";

test("serves Apple components in order, and Android fingerprints once", async () => {
  const fingerprint = Array(32).fill("ab").join(":");
  const handle = createWellKnownHandler({
    ios: { teamId: "TEAMID", bundleId: "com.example.app", paths: [{ path: "/go/no", exclude: true }, "/go/*"] },
    android: { packageName: "com.example.app", sha256Fingerprints: [fingerprint, fingerprint.toUpperCase(), "invalid"] },
  });
  const apple = handle(new Request("https://example.com/.well-known/apple-app-site-association"));
  expect(apple.headers.get("content-type")).toBe("application/json");
  expect(await apple.json()).toEqual({
    applinks: { details: [{ appIDs: ["TEAMID.com.example.app"], components: [{ "/": "/go/no", exclude: true }, { "/": "/go/*" }] }] },
  });
  const android = handle(new Request("https://example.com/.well-known/assetlinks.json"));
  expect(await android.json()).toEqual([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "com.example.app", sha256_cert_fingerprints: [fingerprint.toUpperCase()] },
  }]);
  expect(handle(new Request("https://example.com/.well-known/assetlinks.json", { method: "HEAD" })).body).toBeNull();
});

test("absent configuration and unknown paths have empty 404 responses", async () => {
  const handle = createWellKnownHandler();
  for (const path of ["/.well-known/assetlinks.json", "/.well-known/apple-app-site-association", "/otherwise"]) {
    const response = handle(new Request(`https://example.com${path}`));
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  }
});
