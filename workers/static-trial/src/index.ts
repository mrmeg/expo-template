/**
 * The template's web build with its pages served as files (a trial).
 *
 * For a page, this picks the phone or the desktop file from the width cookie or the
 * User-Agent, as the server render does. Pages with a loader, API routes, addresses with a query and unknown
 * addresses go to Expo Server, which is loaded the first time one is asked for.
 */
import { createRequestHandler } from "expo-server/adapter/workerd";

import { fileOf } from "../../../scripts/pageFile";
import { resolveSsrViewportWidth, SSR_VIEWPORT } from "../../../shared/ssrViewport";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}
interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

const expoServer = createRequestHandler({ build: "./server" });

const PAGE_HEADERS = {
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex",
};

function answer(response: Response, servedBy: "file" | "server"): Response {
  const init: ResponseInit & { encodeBody?: "manual" } = { status: response.status, headers: response.headers };
  if (servedBy === "file" && response.headers.has("content-encoding")) init.encodeBody = "manual";
  const own = new Response(response.body, init);
  for (const [name, value] of Object.entries(PAGE_HEADERS)) own.headers.set(name, value);
  own.headers.set("X-Served-By", servedBy);
  return own;
}

const COMPRESSED_TYPES: Record<string, string> = {
  css: "text/css; charset=utf-8",
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
};

/**
 * One uploaded file, or `null`. The build's own brotli copy goes out when there is one:
 * what Cloudflare compresses per request is about a fifth larger. The binding redirects
 * names like `[id]-….js` and `+not-found-….js` to their encoded spelling, so ask for
 * that one and save the round trip.
 */
async function fileAt(pathname: string, request: Request & { cf?: { clientAcceptEncoding?: string } }, env: Env) {
  let name: string;
  try {
    name = pathname.split("/").map((part) => encodeURIComponent(decodeURIComponent(part))).join("/");
  } catch {
    return null; // A malformed `%` escape names no file.
  }
  const at = (suffix: string) => {
    const url = new URL(request.url);
    url.pathname = name + suffix;
    url.search = "";
    return env.ASSETS.fetch(new Request(url, request));
  };
  const type = COMPRESSED_TYPES[pathname.split(".").pop() ?? ""];
  // The header itself is rewritten on the way in; `cf` has what the browser sent.
  const accepted = request.cf?.clientAcceptEncoding ?? request.headers.get("accept-encoding") ?? "";
  if (type && /\bbr\b/.test(accepted) && !request.headers.has("range")) {
    const file = await at(".br");
    if (file.status !== 404) {
      const headers = new Headers(file.headers);
      headers.set("Content-Type", type);
      headers.set("Content-Encoding", "br");
      headers.append("Vary", "Accept-Encoding");
      const init: ResponseInit & { encodeBody: "manual" } = { status: file.status, headers, encodeBody: "manual" };
      return new Response(file.body, init);
    }
  }
  const file = await at("");
  return file.status === 404 ? null : file;
}

const missing = () => new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    // Where the page files are kept is not an address of its own.
    if (pathname.startsWith("/_pages/")) return missing();

    if (request.method === "GET" || request.method === "HEAD") {
      if (/^\/(_expo\/static|assets|fonts)\//.test(pathname)) {
        return (await fileAt(pathname, request, env)) ?? missing();
      }
      if (!url.search && !pathname.startsWith("/api/") && !pathname.startsWith("/_expo/")) {
        const width = resolveSsrViewportWidth(request.headers.get("cookie"), request.headers.get("user-agent"));
        const layout = width < SSR_VIEWPORT.TABLET ? "phone" : "desktop";
        const address = pathname.replace(/(.)\/+$/, "$1");
        const page = await fileAt(`/_pages/${layout}/${fileOf(address)}`, request, env);
        if (page) {
          const own = answer(page, "file");
          // Without `no-transform`, Cloudflare compresses HTML again and drops the ETag, so a
          // repeat visit would download the page instead of getting a 304.
          own.headers.set("Cache-Control", "public, max-age=0, must-revalidate, no-transform");
          return own;
        }
        const file = await fileAt(pathname, request, env);
        if (file) return file;
      }
    }

    // `/_expo/loaders/tasks.web` and `/_expo/loaders/tasks` are one loader, as in `server/http/createHandler.ts`.
    if (pathname.startsWith("/_expo/loaders/")) url.pathname = pathname.replace(/\.(web|native)$/, "");
    return answer(await expoServer(new Request(url, request), env, ctx), "server");
  },
};
