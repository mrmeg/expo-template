import { createContext, use } from "react";
import { defaultSansPreset, type FontOverrides, type SansPreset, type SerifPreset } from "../constants/fonts";
import type { Look } from "../state/looks";
import { useThemeStore, type ColorOverrides } from "../state/themeStore";

/**
 * The React contexts behind `ThemeColorScope` and `LookScope`, in one module
 * so each scope can reset the other's: a `LookScope` starts its subtree with
 * no color scope from above. Internal (not in the `lib` barrel, and blocked in
 * the export map): apps use the components and the `useThemeColorScope` /
 * `useLookScope` hooks.
 */
export const ThemeColorScopeContext = createContext<ColorOverrides | null>(null);

/** The look a `LookScope` renders its subtree with; null outside any scope. */
export const LookScopeContext = createContext<Look | null>(null);

const NO_FONT_OVERRIDES: FontOverrides = {};

export type FontSettings = {
  fontOverrides: FontOverrides;
  serifPreset: SerifPreset;
  sansPreset: SansPreset;
};

/**
 * What text resolves its families through: the app's `setFonts` and presets,
 * or inside a `LookScope` the scoped look's, following `applyLook`'s rules
 * (no `fonts` is the package faces, no `sans` the default sans, and no `serif`
 * keeps the app's serif). Subscribed, so a `setFonts` call after mount
 * re-renders text outside a scope.
 */
export function useFontSettings(): FontSettings {
  const look = use(LookScopeContext);
  const fontOverrides = useThemeStore((s) => s.fontOverrides);
  const serifPreset = useThemeStore((s) => s.serifPreset);
  const sansPreset = useThemeStore((s) => s.sansPreset);
  if (!look) return { fontOverrides, serifPreset, sansPreset };
  return {
    fontOverrides: look.fonts ?? NO_FONT_OVERRIDES,
    serifPreset: look.serif ?? serifPreset,
    sansPreset: look.sans ?? defaultSansPreset,
  };
}
