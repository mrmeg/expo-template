/**
 * @jest-environment node
 */
/* global require, process, __dirname, describe, it, expect, jest, beforeAll, afterAll */
/**
 * `metro.config.js` wiring for the resolver stubs and scoped dedupes: the
 * exported resolver (after the Sentry and Reanimated wrappers) returns the
 * empty module or the collapsed path for the requests `resolverRules.test.js`
 * covers, and leaves everything else to the upstream resolver.
 */

const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.resolve(__dirname, "../..");
const APP = fs.realpathSync(REPO_ROOT);

let resolveRequest;
// The resolver reads the env per request; pin a blank DSN whatever the shell has.
const savedDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
// Loading the config must set the tree shaking flags (Expo reads them afterwards).
const TREE_SHAKING_FLAGS = ["EXPO_UNSTABLE_TREE_SHAKING", "EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH"];
const savedFlags = Object.fromEntries(TREE_SHAKING_FLAGS.map((name) => [name, process.env[name]]));
let flagsAfterLoad;

beforeAll(() => {
  delete process.env.EXPO_PUBLIC_SENTRY_DSN;
  for (const name of TREE_SHAKING_FLAGS) delete process.env[name];
  resolveRequest = require("../../metro.config.js").resolver.resolveRequest;
  flagsAfterLoad = TREE_SHAKING_FLAGS.map((name) => process.env[name]);
});

afterAll(() => {
  for (const [name, value] of Object.entries(savedFlags)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  if (savedDsn === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
  else process.env.EXPO_PUBLIC_SENTRY_DSN = savedDsn;
});

function resolveWith({ moduleName, originModulePath, platform = "ios", dev = false, environment } = {}) {
  const upstream = jest.fn((_context, name) => ({ type: "sourceFile", filePath: name }));
  const context = {
    originModulePath,
    dev,
    customResolverOptions: environment ? { environment } : {},
    resolveRequest: upstream,
  };
  const result = resolveRequest(context, moduleName, platform);
  return { result, upstream };
}

describe("metro.config.js resolver wiring", () => {
  it("resolves a gated SDK import to the empty module in a blank-env production iOS bundle", () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    const { result, upstream } = resolveWith({
      moduleName: "@sentry/react-native",
      originModulePath: path.join(APP, "client/lib/sentry.ts"),
    });
    expect(result).toEqual({ type: "empty" });
    expect(upstream).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("keeps the SDK in dev bundles and on web", () => {
    for (const request of [{ dev: true }, { platform: "web" }]) {
      const { result } = resolveWith({
        moduleName: "@sentry/react-native",
        originModulePath: path.join(APP, "client/lib/sentry.ts"),
        ...request,
      });
      expect(result).toEqual({ type: "sourceFile", filePath: "@sentry/react-native" });
    }
  });

  it("keeps the SDK once its env is set", () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = "https://key@o0.ingest.sentry.io/0";
    try {
      const { result } = resolveWith({
        moduleName: "@sentry/react-native",
        originModulePath: path.join(APP, "client/lib/sentry.ts"),
      });
      expect(result).toEqual({ type: "sourceFile", filePath: "@sentry/react-native" });
    } finally {
      delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    }
  });

  it("resolves a native-only route from the router context to the empty module on web", () => {
    const { result } = resolveWith({
      moduleName: path.join(APP, "app/(main)/(tabs)/_layout.native.tsx"),
      originModulePath: `${path.join(APP, "app")}?ctx=0123456789abcdef0123456789abcdef01234567`,
      platform: "web",
    });
    expect(result).toEqual({ type: "empty" });
  });

  // The app-level `buffer` is hoisted by `@aws-amplify/react-native`; a fork
  // that `bun run init` pruned of Cognito has no copy to collapse onto.
  const itWithAppBuffer = fs.existsSync(path.join(APP, "node_modules/buffer")) ? it : it.skip;

  itWithAppBuffer("collapses whatwg-url-without-unicode's buffer onto the app-level copy while Amplify ships", () => {
    const request = {
      moduleName: "buffer/",
      originModulePath: path.join(APP, "node_modules/whatwg-url-without-unicode/lib/url-state-machine.js"),
    };
    // Dev bundles keep Amplify, so its buffer copy is in the bundle to collapse onto.
    expect(resolveWith({ ...request, dev: true }).result).toEqual({
      type: "sourceFile",
      filePath: `${fs.realpathSync(path.join(APP, "node_modules/buffer"))}/`,
    });
    // A blank-env production bundle leaves Amplify out: the nested copy stays.
    expect(resolveWith(request).result).toEqual({ type: "sourceFile", filePath: "buffer/" });
  });

  it("strips Sentry User Feedback from web bundles", () => {
    const { result } = resolveWith({
      moduleName: "@sentry/feedback",
      originModulePath: path.join(APP, "node_modules/@sentry/browser/build/npm/esm/prod/index.js"),
      platform: "web",
    });
    expect(result).toEqual({ type: "empty" });
  });

  it("resolves zod's locale barrel to the empty module in client bundles only", () => {
    const originModulePath = path.join(APP, "node_modules/zod/v4/core/index.js");
    for (const platform of ["ios", "web"]) {
      const { result, upstream } = resolveWith({ moduleName: "../locales/index.js", originModulePath, platform });
      expect(result).toEqual({ type: "empty" });
      expect(upstream).not.toHaveBeenCalled();
    }
    const server = resolveWith({ moduleName: "../locales/index.js", originModulePath, environment: "node" });
    expect(server.result).toEqual({ type: "sourceFile", filePath: "../locales/index.js" });
  });

  it("turns on tree shaking and graph optimization when the config loads", () => {
    expect(flagsAfterLoad).toEqual(["1", "1"]);
  });

  it("passes other requests through unchanged", () => {
    const { result } = resolveWith({
      moduleName: "zustand",
      originModulePath: path.join(APP, "client/lib/sentry.ts"),
    });
    expect(result).toEqual({ type: "sourceFile", filePath: "zustand" });
  });
});

describe("metro.config.js server-only stub", () => {
  const loaderPath = path.join(APP, "server/ops/loader.ts");
  const resolveTo = (filePath, environment) => {
    const upstream = jest.fn(() => ({ type: "sourceFile", filePath }));
    const context = {
      originModulePath: path.join(APP, "client/features/tasks/loader.ts"),
      dev: true,
      customResolverOptions: environment ? { environment } : {},
      resolveRequest: upstream,
    };
    return resolveRequest(context, "@/server/ops/loader", "web");
  };

  it("resolves server/ops/loader.ts to the empty module in client bundles, development included", () => {
    expect(resolveTo(loaderPath)).toEqual({ type: "empty" });
  });

  it("keeps it in the node loader bundle and any other module everywhere", () => {
    expect(resolveTo(loaderPath, "node")).toEqual({ type: "sourceFile", filePath: loaderPath });
    const runtime = path.join(APP, "server/ops/runtime.ts");
    expect(resolveTo(runtime)).toEqual({ type: "sourceFile", filePath: runtime });
  });
});

