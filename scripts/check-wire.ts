#!/usr/bin/env bun
/**
 * Wire budget: the bytes a first visit really transfers, measured in a browser.
 *
 * `first-load` reads the `<script src>` set out of the server's HTML, so it cannot
 * see what a page fetches once it hydrates: a lazy boundary that loads on mount, a
 * font, an API call. `/` once transferred 733 kB while `first-load` reported 388 kB,
 * because the Explore rail pulled the whole showcase cluster right after hydration.
 * This starts the production server, opens each route in headless Chrome on a phone
 * profile with a cold cache, waits for the network to go quiet, and sums what Chrome
 * says came over the wire, headers included.
 *
 * Fonts are counted on their own too, against the limit `first-load` uses. That one
 * reads preloads; this one also sees a face `Font.loadAsync` fetches after hydration.
 * Routes in `OWN_FONT_RECORD` are held to their recorded fonts plus the threshold
 * instead. A font asked for after the page has been quiet for 1.5 s is not counted.
 *
 * Usage:
 *   bun run build && bun run wire-budget
 *   bun run wire-budget --update   # rewrite the baseline; commit the result
 *
 * Chrome is $CHROME_PATH, else the first of the usual names on PATH.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { MAX_FONT_BYTES } from "./check-first-load";

export const THRESHOLD = 0.05;
export const ROUTES = ["/", "/settings", "/tasks", "/screen-form", "/components"];
/** Routes that draw more than `MAX_FONT_BYTES` on purpose: the gallery shows every family. */
export const OWN_FONT_RECORD = new Set(["/components"]);

const BASELINE_PATH = path.join(__dirname, "wire-baseline.json");
const QUIET_MS = 1500;
const ROUTE_TIMEOUT_MS = 60_000;
const PHONE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

type RouteMeasure = { bytes: number; requests: number; fontBytes: number };
type CdpMessage = { id?: number; sessionId?: string; method?: string; params?: any; result?: any; error?: { message: string } };
type Cdp = {
  send: (method: string, params?: object, sessionId?: string) => Promise<any>;
  on: (handler: (message: CdpMessage) => void) => () => void;
  close: () => void;
};

const kB = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;

/**
 * One line per route against the baseline, and whether any is over. A route with
 * no baseline entry fails: it has no budget, so nothing would catch it growing.
 */
export function compareToBaseline(
  measured: Record<string, RouteMeasure>,
  baseline: Record<string, { bytes: number; fontBytes?: number }>,
  threshold = THRESHOLD,
) {
  const lines: string[] = [];
  let failed = false;
  for (const [route, { bytes, requests, fontBytes }] of Object.entries(measured)) {
    const record = OWN_FONT_RECORD.has(route) ? (baseline[route]?.fontBytes ?? 0) : 0;
    const fontLimit = Math.max(MAX_FONT_BYTES, record * (1 + threshold));
    if (fontBytes > fontLimit) {
      failed = true;
      lines.push(`${route}: ${kB(fontBytes)} of fonts, over the ${kB(fontLimit)} limit. See docs/brand.md, Your own typeface.`);
    }
    const budget = baseline[route]?.bytes;
    if (budget === undefined) {
      failed = true;
      lines.push(`${route}: ${kB(bytes)}, no baseline. Run \`bun run wire-budget --update\`.`);
      continue;
    }
    const growth = (bytes - budget) / budget;
    const over = growth > threshold;
    failed ||= over;
    const percent = `${growth >= 0 ? "+" : ""}${(growth * 100).toFixed(1)}%`;
    lines.push(`${route}: ${kB(bytes)} in ${requests} requests (${percent} of ${kB(budget)})${over ? "  OVER" : ""}`);
  }
  return { failed, lines };
}

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const name of ["google-chrome", "chromium", "chromium-browser", "chrome"]) {
    const found = spawnSync("which", [name], { encoding: "utf8" }).stdout?.trim();
    if (found) return found;
  }
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  return existsSync(mac) ? mac : null;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(origin: string, child: ChildProcess) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("The server exited. Did `bun run build` run?");
    try {
      await fetch(origin, { method: "HEAD" });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("The server did not start within 30 s.");
}

function launchChrome(chromePath: string, profile: string) {
  const chrome = spawn(
    chromePath,
    ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const endpoint = new Promise<string>((resolve, reject) => {
    let log = "";
    chrome.stderr.on("data", (chunk) => {
      log += chunk;
      const match = /DevTools listening on (ws:\S+)/.exec(log);
      if (match) resolve(match[1]);
    });
    chrome.once("exit", () => reject(new Error(`Chrome exited early:\n${log.slice(-500)}`)));
  });
  return { chrome, endpoint };
}

/** A Chrome DevTools connection: `send` for commands, `on` for one session's events. */
function connect(endpoint: string): Promise<Cdp> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint);
    const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
    const handlers = new Set<(message: CdpMessage) => void>();
    let nextId = 1;
    socket.addEventListener("error", () => reject(new Error("Could not reach Chrome.")));
    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(String(data)) as CdpMessage;
      const waiting = message.id ? pending.get(message.id) : undefined;
      if (message.id && waiting) {
        const { resolve: done, reject: fail } = waiting;
        pending.delete(message.id);
        if (message.error) fail(new Error(message.error.message));
        else done(message.result);
      } else {
        for (const handler of handlers) handler(message);
      }
    });
    socket.addEventListener("open", () =>
      resolve({
        send: (method, params = {}, sessionId) =>
          new Promise((done, fail) => {
            const id = nextId++;
            pending.set(id, { resolve: done, reject: fail });
            socket.send(JSON.stringify({ id, method, params, sessionId }));
          }),
        on: (handler) => {
          handlers.add(handler);
          return () => handlers.delete(handler);
        },
        close: () => socket.close(),
      }),
    );
  });
}

/** Opens `url` in a fresh browser context and sums what came over the wire. */
async function measureRoute(cdp: Cdp, url: string): Promise<RouteMeasure> {
  const { browserContextId } = await cdp.send("Target.createBrowserContext");
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method: string, params?: object) => cdp.send(method, params, sessionId);

  const inFlight = new Set<string>();
  const uncaught: string[] = [];
  let bytes = 0;
  let requests = 0;
  let fontBytes = 0;
  const fonts = new Set<string>();
  let lastActivity = Date.now();
  const off = cdp.on((message) => {
    if (message.sessionId !== sessionId) return;
    const { method, params } = message;
    if (method === "Network.requestWillBeSent") {
      inFlight.add(params.requestId);
      requests += 1;
      lastActivity = Date.now();
    } else if (method === "Network.responseReceived") {
      if (params.type === "Font") fonts.add(params.requestId);
    } else if (method === "Network.loadingFinished") {
      inFlight.delete(params.requestId);
      bytes += params.encodedDataLength;
      if (fonts.has(params.requestId)) fontBytes += params.encodedDataLength;
      lastActivity = Date.now();
    } else if (method === "Network.loadingFailed") {
      inFlight.delete(params.requestId);
      lastActivity = Date.now();
    } else if (method === "Runtime.exceptionThrown") {
      uncaught.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    }
  });

  await send("Network.enable");
  await send("Runtime.enable");
  await send("Emulation.setUserAgentOverride", { userAgent: PHONE_USER_AGENT });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url });

  const deadline = Date.now() + ROUTE_TIMEOUT_MS;
  while (inFlight.size > 0 || requests === 0 || Date.now() - lastActivity < QUIET_MS) {
    if (Date.now() > deadline) throw new Error(`${url} did not go quiet within ${ROUTE_TIMEOUT_MS / 1000} s.`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  off();
  await cdp.send("Target.disposeBrowserContext", { browserContextId });
  if (uncaught.length > 0) throw new Error(`${url} threw while loading: ${uncaught[0]}`);
  return { bytes, requests, fontBytes };
}

async function main() {
  const chromePath = findChrome();
  if (!chromePath) throw new Error("No Chrome found. Set CHROME_PATH.");

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn("bun", ["./server.bun.ts"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
  const profile = mkdtempSync(path.join(tmpdir(), "wire-budget-"));
  const { chrome, endpoint } = launchChrome(chromePath, profile);
  try {
    await waitForServer(origin, server);
    const cdp = await connect(await endpoint);
    const measured: Record<string, RouteMeasure> = {};
    for (const route of ROUTES) measured[route] = await measureRoute(cdp, `${origin}${route}`);
    cdp.close();

    if (process.argv.includes("--update")) {
      writeFileSync(BASELINE_PATH, `${JSON.stringify(measured, null, 2)}\n`);
      for (const [route, { bytes, requests, fontBytes }] of Object.entries(measured)) {
        console.log(`${route}: ${kB(bytes)} in ${requests} requests, ${kB(fontBytes)} of it fonts`);
      }
      console.log("Baseline updated.");
      return;
    }

    const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
    const { failed, lines } = compareToBaseline(measured, baseline);
    for (const line of lines) console.log(line);
    if (failed) {
      console.error(
        `A route is over its budget. Find what it fetches with \`bun run analyze\`, then see ` +
          "docs/bundle-analysis.md, Wire Budget.",
      );
      process.exitCode = 1;
    }
  } finally {
    server.kill();
    chrome.kill();
    // Chrome can still be writing to its profile as it exits.
    await new Promise((resolve) => setTimeout(resolve, 200));
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
