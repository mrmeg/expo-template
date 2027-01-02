export interface WellKnownOptions {
  ios?: {
    teamId: string;
    bundleId: string;
    paths: readonly (string | { path: string; exclude?: boolean })[];
  };
  android?: {
    packageName: string;
    sha256Fingerprints: readonly string[];
  };
}

const fingerprint = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;

export function createWellKnownHandler({ ios, android }: WellKnownOptions = {}) {
  const paths = ios?.paths.map((entry) => typeof entry === "string" ? { "/": entry } : {
    "/": entry.path,
    ...(entry.exclude ? { exclude: true } : {}),
  });
  const apple = ios?.teamId.trim() && ios.bundleId.trim() && paths?.length
    ? { applinks: { details: [{ appIDs: [`${ios.teamId.trim()}.${ios.bundleId.trim()}`], components: paths }] } }
    : null;
  const fingerprints = [...new Set(android?.sha256Fingerprints.map((entry) => entry.trim().toUpperCase())
    .filter((entry) => fingerprint.test(entry)))];
  const assetLinks = android?.packageName.trim() && fingerprints.length
    ? [{
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: android.packageName.trim(), sha256_cert_fingerprints: fingerprints },
    }]
    : null;

  return function wellKnown(request: Request): Response {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const pathname = new URL(request.url).pathname;
    const body = pathname === "/.well-known/apple-app-site-association" ? apple
      : pathname === "/.well-known/assetlinks.json" ? assetLinks : null;
    if (!body) return new Response(null, { status: 404 });
    return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" },
    });
  };
}
