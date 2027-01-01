/** @jest-environment node */
import { createAppWellKnownHandler } from "../wellKnown";

const APPLE = "https://example.com/.well-known/apple-app-site-association";
const ANDROID = "https://example.com/.well-known/assetlinks.json";
const FINGERPRINT = Array.from({ length: 32 }, () => "AB").join(":");

describe("the app-link files", () => {
  test("a blank environment claims nothing", () => {
    const handle = createAppWellKnownHandler({ APPLE_TEAM_ID: " ", ANDROID_CERT_SHA256: "" });
    expect(handle(new Request(APPLE)).status).toBe(404);
    expect(handle(new Request(ANDROID)).status).toBe(404);
  });

  test("each file answers as JSON once its variable is set, for this app's ids", async () => {
    const handle = createAppWellKnownHandler({ APPLE_TEAM_ID: "ABCDE12345", ANDROID_CERT_SHA256: `${FINGERPRINT}, ${FINGERPRINT}` });
    const apple = handle(new Request(APPLE));
    expect(apple.headers.get("content-type")).toContain("application/json");
    const { applinks } = await apple.json();
    expect(applinks.details[0].appIDs).toEqual(["ABCDE12345.com.example.template"]);
    expect(applinks.details[0].components[0]).toEqual({ "/": "/api/*", exclude: true });
    const [link] = await handle(new Request(ANDROID)).json();
    expect(link.target).toMatchObject({ package_name: "com.example.template", sha256_cert_fingerprints: [FINGERPRINT] });
  });
});
