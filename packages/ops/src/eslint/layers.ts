/**
 * Which layer a file is in, and where an import specifier points, as paths
 * relative to the project root. Plain string handling (no `node:path`): the
 * root, the file and the folders are posix-normalized first, so Windows paths
 * work too.
 */

export interface LayerFolders {
  /** Operation definitions and pure rules. Default `core`. */
  core: string;
  /** Framework-free client modules. Default `client/logic`. */
  clientLogic: string;
  /** Views and bindings. Default `client`. */
  client: string;
  /** Expo Router routes. Default `app`. */
  app: string;
  /** API routes inside `app`: server code. Default `app/api`. */
  appApi: string;
  /** Handlers and the runtime. Default `server`. */
  server: string;
}

export interface LayerOptions extends Partial<LayerFolders> {
  /** The project root the folders are relative to. Default: ESLint's working directory. */
  root?: string;
  /**
   * Import aliases that point into the project, prefix to folder relative to
   * the root. Default `{ "@/": "" }` (the template's `@/*` path).
   */
  aliases?: Record<string, string>;
  /**
   * File names of web loader modules, which run only on the server and so
   * may import `server/` from `client/` or `app/` (`ops/no-server-in-client`
   * lets them). A pattern is a whole file name (`loader.ts`) or `*` and a
   * suffix (`*.loader.ts`). Default `["loader.ts", "*.loader.ts"]`.
   */
  loaderFiles?: string[];
  /**
   * Package entries, by exact name, that `core/` may import besides zod and
   * `@mrmeg/ops`: packages of definitions that load anywhere, such as
   * `@mrmeg/expo-platform/push`. Default none.
   */
  corePackages?: string[];
}

export const DEFAULT_FOLDERS: LayerFolders = {
  core: "core",
  clientLogic: "client/logic",
  client: "client",
  app: "app",
  appApi: "app/api",
  server: "server",
};

export const DEFAULT_ALIASES: Record<string, string> = { "@/": "" };

export const DEFAULT_LOADER_FILES: readonly string[] = ["loader.ts", "*.loader.ts"];

/** The JSON Schema every layer rule's options object follows. */
export const LAYER_OPTIONS_SCHEMA = [
  {
    type: "object",
    properties: {
      root: { type: "string" },
      core: { type: "string" },
      clientLogic: { type: "string" },
      client: { type: "string" },
      app: { type: "string" },
      appApi: { type: "string" },
      server: { type: "string" },
      aliases: { type: "object", additionalProperties: { type: "string" } },
      loaderFiles: { type: "array", items: { type: "string" } },
      corePackages: { type: "array", items: { type: "string" } },
    },
    additionalProperties: false,
  },
];

/** Forward slashes, no `.` segments, `..` folded where it can be. Keeps a leading `/` (or a drive letter). */
export function normalize(path: string): string {
  const slashed = path.replace(/\\/g, "/");
  const absolute = slashed.startsWith("/");
  const out: string[] = [];
  for (const segment of slashed.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === ".." && out.length > 0 && out[out.length - 1] !== "..") out.pop();
    else out.push(segment);
  }
  return (absolute ? "/" : "") + out.join("/");
}

function isAbsolute(path: string): boolean {
  return path.startsWith("/") || path.startsWith("\\") || /^[a-zA-Z]:[\\/]/.test(path);
}

function join(...parts: string[]): string {
  return normalize(parts.filter((part) => part !== "").join("/"));
}

function dirname(path: string): string {
  const index = path.lastIndexOf("/");
  return index <= 0 ? (path.startsWith("/") ? "/" : "") : path.slice(0, index);
}

/** `path` relative to `root`, or null when it is outside it. */
function within(root: string, path: string): string | null {
  if (path === root) return "";
  const prefix = root.endsWith("/") ? root : `${root}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : null;
}

export interface ResolvedLayers {
  folders: LayerFolders;
  root: string;
  aliases: [prefix: string, target: string][];
  loaderFiles: readonly string[];
  corePackages: readonly string[];
}

export function resolveLayers(options: LayerOptions | undefined, cwd: string): ResolvedLayers {
  const folders = { ...DEFAULT_FOLDERS };
  for (const key of Object.keys(DEFAULT_FOLDERS) as (keyof LayerFolders)[]) {
    const value = options?.[key];
    if (typeof value === "string" && value.trim()) folders[key] = normalize(value).replace(/^\//, "");
  }
  const base = normalize(cwd);
  const root = options?.root ? (isAbsolute(options.root) ? normalize(options.root) : join(base, options.root)) : base;
  const aliases = Object.entries(options?.aliases ?? DEFAULT_ALIASES)
    // Longest prefix first, so `@/core/` would win over `@/`.
    .sort(([a], [b]) => b.length - a.length);
  return {
    folders,
    root,
    aliases,
    loaderFiles: options?.loaderFiles ?? DEFAULT_LOADER_FILES,
    corePackages: options?.corePackages ?? [],
  };
}

/** True when the file (a path relative to the root) is a web loader module by its name. */
export function isLoaderFile(layers: ResolvedLayers, path: string | null): boolean {
  if (path === null) return false;
  const name = path.slice(path.lastIndexOf("/") + 1);
  return layers.loaderFiles.some((pattern) => (pattern.startsWith("*") ? name.endsWith(pattern.slice(1)) && name.length > pattern.length - 1 : name === pattern));
}

/** The file's path relative to the root, or null when it is outside it. */
export function projectPath(layers: ResolvedLayers, filename: string, cwd: string): string | null {
  const absolute = isAbsolute(filename) ? normalize(filename) : join(normalize(cwd), filename);
  return within(layers.root, absolute);
}

/** True when `path` (relative to the root) is the folder or inside it. */
export function inFolder(path: string | null, folder: string): boolean {
  if (path === null) return false;
  return path === folder || path.startsWith(`${folder}/`);
}

/**
 * `app/` files that run on the server: the API folder, any other API route
 * (Expo Router names them `+api`, as in `app/.well-known/[...file]+api.ts`)
 * and the route middleware.
 */
export function isAppServerFile(layers: ResolvedLayers, path: string | null): boolean {
  if (path === null) return false;
  const inApp = inFolder(path, layers.folders.app);
  return inFolder(path, layers.folders.appApi) || (inApp && /\+api\.[cm]?[jt]sx?$/.test(path)) || path.startsWith(`${layers.folders.app}/+middleware.`);
}

/** A non-API file under `app/`: a route, a layout, a view. */
export function isAppViewFile(layers: ResolvedLayers, path: string | null): boolean {
  return inFolder(path, layers.folders.app) && !isAppServerFile(layers, path);
}

export type ImportTarget =
  /** A relative or absolute specifier, or an alias: where it lands, relative to the root (null outside it). */
  | { kind: "project"; path: string | null; via: "relative" | "alias" }
  /** A package (or a built-in). */
  | { kind: "package"; name: string };

/** Where `source`, imported by the file at `fromPath` (relative to the root), points. */
export function importTarget(layers: ResolvedLayers, fromPath: string, source: string): ImportTarget {
  if (source === "." || source === ".." || source.startsWith("./") || source.startsWith("../")) {
    const landed = normalize(join(dirname(fromPath), source));
    return { kind: "project", path: landed.startsWith("..") ? null : landed, via: "relative" };
  }
  if (isAbsolute(source)) return { kind: "project", path: within(layers.root, normalize(source)), via: "relative" };
  for (const [prefix, target] of layers.aliases) {
    if (source.startsWith(prefix)) {
      const landed = normalize(join(target, source.slice(prefix.length)));
      return { kind: "project", path: landed.startsWith("..") ? null : landed.replace(/^\//, ""), via: "alias" };
    }
  }
  return { kind: "package", name: source };
}

/** `name` itself or one of its subpaths: `react` matches `react/jsx-runtime`, not `react-dom`. */
export function isPackage(source: string, name: string): boolean {
  return source === name || source.startsWith(`${name}/`);
}
