/** One export of a barrel: the module to load, and the name to read off it. */
export interface BarrelTarget {
  request: string;
  exportName: string;
}

export interface BarrelImportsOptions {
  /** Packages whose own relative barrels are followed. They must ship compiled CommonJS. Default `["expo-router"]`. */
  packages?: string[];
}

/** What Babel hands a plugin, reduced to what this one reads. */
type BabelApi = { types: unknown };

/** The Babel plugin. Add it to `plugins` for the bundles `shouldRewriteBarrels` accepts. */
declare function barrelImports(api: BabelApi): { name: string; visitor: Record<string, unknown> };

declare namespace barrelImports {
  /** Whether a Babel caller is a production client bundle for web. Pass it to `api.caller`. */
  function shouldRewriteBarrels(
    caller: { platform?: string; isServer?: boolean; isDev?: boolean } | undefined,
  ): boolean;
  /** Whether a compiled CommonJS module's top level only declares re-exports. */
  function isPureBarrel(file: string): boolean;
  /** The module that gives `file` its export `name`, following pure barrels only. */
  function findDefinition(file: string, name: string): { file: string; exportName: string } | null;
  function readReactNativeWebExports(from: string): Map<string, BarrelTarget> | null;
  function readEsModuleIndex(packageName: string, indexPath: string, from: string): Map<string, BarrelTarget> | null;
  function readExpoRouterExports(from: string): Map<string, BarrelTarget> | null;
}

export = barrelImports;
