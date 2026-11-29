/**
 * `opsLint` from `@mrmeg/ops/eslint`, for `eslint.config.mjs` and
 * `eslint.layers.config.mjs`.
 *
 * An app on the published package imports it as is. In this monorepo the
 * package is read from source and never built, so its `dist` entry is missing:
 * load `packages/ops/src/eslint` instead, as TypeScript (Node strips the
 * types), resolving its extensionless relative imports to `.ts` files. The
 * resolve hook only answers imports that would otherwise fail.
 */
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

let hooked = false;

export async function loadOpsLint() {
  try {
    return (await import("@mrmeg/ops/eslint")).opsLint;
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
  }
  if (!hooked) {
    hooked = true;
    registerHooks({
      resolve(specifier, context, nextResolve) {
        try {
          return nextResolve(specifier, context);
        } catch (error) {
          const relative = specifier.startsWith("./") || specifier.startsWith("../");
          if (error?.code !== "ERR_MODULE_NOT_FOUND" || !relative || path.extname(specifier)) throw error;
          return nextResolve(`${specifier}.ts`, context);
        }
      },
    });
  }
  const source = path.join(ROOT, "packages/ops/src/eslint/index.ts");
  return (await import(pathToFileURL(source).href)).opsLint;
}
