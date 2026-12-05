import { use, type ReactNode } from "react";
import { refinedLook, type Look } from "./looks";
import { LookScopeContext, ThemeColorScopeContext } from "../lib/scopeContexts";

/**
 * Switch the app's look off for a subtree. Kit components inside render with
 * `look` (the package default, Refined, when omitted) whatever the app set
 * with `applyLook`, `setColors`, `setFonts`, `setShape` or `setTreatments`;
 * everything outside keeps the app's look. It is React context, so it applies
 * only to what renders inside it and ends when the subtree unmounts.
 *
 * Use it for screens that carry a theme of their own, such as a storefront in
 * a shop's colors: put a `ThemeColorScope` inside it for those colors. A
 * `ThemeColorScope` above the `LookScope` does not reach in; the scope starts
 * from the look alone.
 *
 * ```tsx
 * <LookScope>
 *   <ThemeColorScope colors={shop.colors}>
 *     <ShopScreen />
 *   </ThemeColorScope>
 * </LookScope>
 * ```
 *
 * It follows `applyLook`'s rules: a slot the look leaves out is the package
 * default, and a look without `serif` keeps the app's serif. The scheme, the
 * contrast level and the app's own extension color tokens still come from the
 * app. A look's `sans` faces must already be loaded, as for `applyLook`.
 */
export function LookScope({
  look = refinedLook,
  children,
}: {
  /** The look the subtree renders with. Defaults to `refinedLook`, the package default. */
  look?: Look;
  children: ReactNode;
}) {
  return (
    <LookScopeContext.Provider value={look}>
      <ThemeColorScopeContext.Provider value={null}>{children}</ThemeColorScopeContext.Provider>
    </LookScopeContext.Provider>
  );
}

/** The look of the nearest `LookScope`, or null outside any scope (the app's look applies). */
export function useLookScope(): Look | null {
  return use(LookScopeContext);
}
