import { AccessibilityInfo, Appearance, Platform } from "react-native";
import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ResolvedContrast, ThemeColors } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { defaultSansPreset, type FontOverrides, type SansPreset, type SerifPreset } from "../constants/fonts";

const THEME_KEY = "user-theme-preference";
const CONTRAST_KEY = "user-contrast-preference";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export type ContrastPreference = "system" | "standard" | "more";
export type { ResolvedContrast };

/**
 * Key the persisted preference lives under (`localStorage` on web,
 * `AsyncStorage` on native). Exported so a host app's pre-boot script — e.g.
 * the blocking color-scheme script in `app/+html.tsx` — can read the same
 * value the store does.
 */
export const THEME_STORAGE_KEY = THEME_KEY;

/**
 * Key the persisted contrast preference lives under (`localStorage` on web,
 * `AsyncStorage` on native). Exported for the same reason as
 * `THEME_STORAGE_KEY`: the blocking script in `app/+html.tsx` reads it.
 */
export const CONTRAST_STORAGE_KEY = CONTRAST_KEY;

function isThemePreference(value: string): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

function isContrastPreference(value: string): value is ContrastPreference {
  return value === "system" || value === "standard" || value === "more";
}

/**
 * Per-scheme color overrides a host app can inject to brand the package.
 *
 * The package ships a neutral default palette (see `constants/colors.ts`).
 * A consuming app almost always has its own brand palette; without a way to
 * push it in, package components (Badge, Button, inputs, …) render with the
 * package's colors while app-authored siblings render with the app's — the
 * two disagree on what e.g. `primary` means, producing collisions such as
 * white text on a white badge. `setColors` lets the app forward its palette
 * once so every package component resolves against the same source of truth.
 *
 * Each scheme is `Partial<ThemeColors>`: only the keys provided are overridden,
 * so an app can re-skin `primary`/`accent` while inheriting neutral defaults.
 */
export type ColorOverrides = {
  light?: Partial<ThemeColors>;
  dark?: Partial<ThemeColors>;
};

/** A radius override for one shape slot. `0` is square corners; `9999` is a pill. */
export type ShapeSlotOverride = {
  /** Border radius for every component in the slot. A caller `style` still wins. */
  borderRadius?: number;
};

/**
 * Shape overrides a host app can inject, grouped per slot. Every field is
 * optional; omitted fields keep the package default. Components read their
 * slot through `useShape(slot)` and layer it after the static radius, before
 * the caller's `style`.
 *
 * | Slot | Components | Package default |
 * |---|---|---|
 * | `button` | Button (every preset), ToggleGroup `variant="chip"` | `spacing.radiusSm` (8) |
 * | `input` | TextInput (not `underlined`), Select trigger, InputOTP cells | `spacing.radiusSm` (8) |
 * | `card` | Card, StatCard, EmptyState (`bordered`), SkeletonCard, Notification | `spacing.radiusLg` (14) |
 * | `sheet` | BottomSheet top corners (where the platform lets the sheet draw them: web, Android) | platform |
 * | `badge` | Badge | `spacing.radiusFull` |
 * | `dialog` | Dialog and AlertDialog content | `spacing.radiusLg` (14) |
 */
export type ShapeOverrides = {
  button?: ShapeSlotOverride & {
    /**
     * Whether the `default` preset renders its shadow. Package default: true.
     * Other presets stay flat regardless; the per-instance `withShadow` prop
     * still wins over this.
     */
    withShadow?: boolean;
  };
  input?: ShapeSlotOverride;
  card?: ShapeSlotOverride;
  sheet?: ShapeSlotOverride;
  badge?: ShapeSlotOverride;
  dialog?: ShapeSlotOverride;
};

export type ShapeSlot = keyof ShapeOverrides;

/**
 * The package's own corner radius per shape slot (the table on
 * `ShapeOverrides`): the Refined look. `"platform"` means the platform draws
 * the corners (the `sheet` slot), so there is no number. `defaultButtonShadow`
 * is the `button.withShadow` default.
 */
export const defaultShapeRadius: Record<ShapeSlot, number | "platform"> = {
  button: spacing.radiusSm,
  input: spacing.radiusSm,
  card: spacing.radiusLg,
  sheet: "platform",
  badge: spacing.radiusFull,
  dialog: spacing.radiusLg,
};

/** `button.withShadow` when no shape override sets it. */
export const defaultButtonShadow = true;

/**
 * Component treatments a host app (or a look, see `applyLook`) can switch.
 * Every field is optional; omitted fields keep the package default, which is
 * the Refined look. `classicLook` sets the pre-0.35 treatments.
 *
 * | Treatment | Values (default first) | What it changes |
 * |---|---|---|
 * | `segmentedSelection` | `"surface"` · `"accent"` | SegmentedControl's selected segment where the kit draws it (web): a raised pill on the `muted` track (`background` in light, `borderStrong` in dark), or an `accent` fill |
 * | `switchTrack` | `"primary"` · `"accent"` | Switch's on-track: `primary` for both variants, or `accent` (`variant="ios"` keeps the system green) |
 * | `eyebrow` | `"sentence"` · `"uppercase"` | The `eyebrow` role: 13 medium, as written, no tracking; or 12 semibold, UPPERCASE, +0.08em |
 * | `focusRing` | `"soft"` · `"offset"` | Web focus ring: a 3px `ring` halo at 50%, stronger where a lighter `ring` needs it to reach 3:1 on `background`; or a 2px `background` gap plus a 2px `ring` |
 * | `elevation` | `"hairline"` · `"layered"` | `subtle` shadow (default Button, Card): a 1px light shadow and none in dark, the 1px `border` carrying the edge; or the dual-layer shadows with the dark top highlight |
 * | `chrome` | `"solid"` · `"glass"` | The app's floating chrome (tab bar, top bar, headers) and the ambient glow behind its screens. The kit's components do not read it; the host app's navigation does (`useTreatment("chrome")`), drawing `Glass` and `AmbientGlow` |
 * | `surface` | `"flat"` · `"lit"` | Card (default variant) and Drawer panels: flat fills, or a soft `accent` light across the top (`useLitSurface`), with a 1px top highlight on cards in dark |
 */
export type TreatmentOverrides = {
  segmentedSelection?: "surface" | "accent";
  switchTrack?: "primary" | "accent";
  eyebrow?: "sentence" | "uppercase";
  focusRing?: "soft" | "offset";
  elevation?: "hairline" | "layered";
  chrome?: "solid" | "glass";
  surface?: "flat" | "lit";
};

export type Treatment = keyof TreatmentOverrides;

/** The package's own treatments: the Refined look. */
export const defaultTreatments: Required<TreatmentOverrides> = {
  segmentedSelection: "surface",
  switchTrack: "primary",
  eyebrow: "sentence",
  focusRing: "soft",
  elevation: "hairline",
  chrome: "solid",
  surface: "flat",
};

export type ThemeStore = {
  userTheme: ThemePreference;
  /**
   * The device's own scheme. On iOS it is the last one seen while `userTheme`
   * is `"light"` or `"dark"`: the kit then overrides the app's appearance and
   * iOS reports the override. It is read again on the way back to `"system"`.
   */
  systemTheme: ResolvedTheme;
  /**
   * The contrast level the user chose: `"system"` (default) follows the OS
   * (`prefers-contrast: more` on web, Increase Contrast on iOS, high text
   * contrast on Android), `"standard"` / `"more"` force one. Layered on top of
   * light/dark, not a theme of its own.
   *
   * "More" contrast darkens a handful of tokens (`contrastColorOverrides`).
   * Tokens the app overrides through `setColors` / `ThemeColorScope` / a look
   * (e.g. `applyLook(classicLook)`, which sets full palettes) keep the app's
   * value under more contrast: the app owns those.
   */
  userContrast: ContrastPreference;
  /**
   * The OS contrast level. Boots as `"standard"` so a web app's first render
   * matches the server markup; real values arrive from the OS listener.
   */
  systemContrast: ResolvedContrast;
  /**
   * True once the persisted preference has actually been read (or explicitly
   * set by the user). Until then `userTheme` / `systemTheme` still hold the
   * boot defaults ("system" / light), so a host app that needs to hold a
   * paint until the real preference is known can wait on this. Mirrors
   * `hasLoadedOnboarding` in the host app's onboarding store.
   */
  hasLoadedTheme: boolean;
  /**
   * App-injected palette overrides, applied by `useTheme` on top of the
   * package defaults. Empty by default — zero override means the package
   * behaves exactly as before this field existed (fully backward compatible).
   */
  colorOverrides: ColorOverrides;
  /**
   * App-injected font overrides, applied by `StyledText` on top of the package
   * defaults. Empty by default — zero override means the package behaves
   * exactly as before this field existed (fully backward compatible).
   */
  fontOverrides: FontOverrides;
  /**
   * App-injected shape overrides (radii per slot, the default Button preset's
   * shadow). Same contract as the other override slots: empty by default,
   * fully backward compatible when unset.
   */
  shapeOverrides: ShapeOverrides;
  /**
   * App-injected component treatments (see `TreatmentOverrides`). Same
   * contract as the other override slots: empty means the package defaults.
   */
  treatmentOverrides: TreatmentOverrides;
  /**
   * Which serif the `serif` variant resolves to when no `setFonts` serif
   * override exists: `"georgia"` (default, the system face) or
   * `"newsreader"`, set by `useResources({ serif: "newsreader" })` once its
   * files or stylesheet are in place. Read by `resolveFontStyle` through
   * `StyledText` and `useFontStyle`.
   */
  serifPreset: SerifPreset;
  /**
   * Which sans the `sansSerif` variant resolves to when no `setFonts`
   * sansSerif override exists: `"allo"` (default) or another preset, set by
   * `useResources({ sans, sansFonts })` or by `applyLook` once the
   * faces are loaded.
   */
  sansPreset: SansPreset;
  /**
   * Choose a theme and persist it; `"system"` follows the OS again. On iOS a
   * `"light"` or `"dark"` choice also goes to `Appearance.setColorScheme`, so
   * the parts the system draws (native tab bar and slider, keyboard, alerts)
   * match. The status bar icons of a native stack need `statusBarStyle` too;
   * see the `StatusBar` doc.
   */
  setTheme: (theme: ThemePreference) => void;
  setSystemTheme: (theme: ResolvedTheme) => void;
  /** Choose a contrast level and persist it; `"system"` follows the OS again. */
  setContrast: (contrast: ContrastPreference) => void;
  setSystemContrast: (contrast: ResolvedContrast) => void;
  /**
   * Replace the active color overrides. Pass `{}` (or omit both schemes) to
   * clear overrides and fall back to the package defaults.
   */
  setColors: (overrides: ColorOverrides) => void;
  /**
   * Replace the active font overrides. Pass `{}` to clear them and fall back
   * to the package's bundled faces.
   *
   * Call this once at startup, after the app's fonts have been registered
   * (e.g. alongside `setColors` in a theme-sync component). Apps loading
   * per-weight faces via `expo-font` should also pass
   * `webWeightStrategy: "family"` — see `FontWeightStrategy`.
   */
  setFonts: (overrides: FontOverrides) => void;
  /**
   * Replace the active shape overrides. Pass `{}` to clear them and fall back
   * to the package defaults (see the slot table on `ShapeOverrides`: button
   * and input radius 8 = `spacing.radiusSm`, card and dialog 14 =
   * `spacing.radiusLg`, badge pill, default-preset shadow on).
   */
  setShape: (overrides: ShapeOverrides) => void;
  /**
   * Replace the active treatment overrides. Pass `{}` to fall back to the
   * package defaults (`defaultTreatments`).
   */
  setTreatments: (overrides: TreatmentOverrides) => void;
  /** Switch the serif preset. `useResources` calls this; apps rarely need to. */
  setSerifPreset: (preset: SerifPreset) => void;
  /** Switch the sans preset. `useResources` and `applyLook` call this. */
  setSansPreset: (preset: SansPreset) => void;
  loadTheme: () => void;
};

export function resolveThemePreference(
  userTheme: ThemePreference,
  systemTheme: ResolvedTheme
): ResolvedTheme {
  return userTheme === "system" ? systemTheme : userTheme;
}

export function resolveContrastPreference(
  userContrast: ContrastPreference,
  systemContrast: ResolvedContrast
): ResolvedContrast {
  return userContrast === "system" ? systemContrast : userContrast;
}

const MORE_CONTRAST_QUERY = "(prefers-contrast: more)";

function canMatchMedia(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && typeof window.matchMedia === "function";
}

/** The OS contrast level, synchronously where the platform allows (web); else "standard". */
function getSystemContrast(): ResolvedContrast {
  if (canMatchMedia()) {
    return window.matchMedia(MORE_CONTRAST_QUERY).matches ? "more" : "standard";
  }
  return "standard";
}

/**
 * Native OS contrast reads are async promises and the accessibility-info
 * functions differ per platform. Everything is guarded and rejections are
 * swallowed: a missing function or a failed read leaves the contrast as is.
 */
function nativeContrastAccessors(): { read: string; event: string } | null {
  if (Platform.OS === "ios") {
    return { read: "isDarkerSystemColorsEnabled", event: "darkerSystemColorsChanged" };
  }
  if (Platform.OS === "android") {
    return { read: "isHighTextContrastEnabled", event: "highTextContrastChanged" };
  }
  return null;
}

function readNativeContrast(): void {
  const accessors = nativeContrastAccessors();
  const read = (AccessibilityInfo as unknown as Record<string, unknown> | undefined)?.[accessors?.read ?? ""];
  if (typeof read !== "function") return;
  try {
    Promise.resolve((read as () => Promise<boolean>).call(AccessibilityInfo))
      .then((enabled) => {
        useThemeStore.getState().setSystemContrast(enabled ? "more" : "standard");
      })
      .catch(() => {
        // Keep the current contrast if the OS read fails
      });
  } catch {
    // A throwing accessor is treated like a missing one
  }
}

function getSystemTheme(): ResolvedTheme {
  if (Platform.OS === "web" && typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

/**
 * The light or dark choice the kit holds on the app's windows (iOS), or `null`
 * while the app follows the phone.
 */
let nativeThemeOverride: ResolvedTheme | null = null;

/**
 * iOS: give the app's windows the chosen scheme. The parts the system draws
 * (native tab bar and slider, keyboard, alerts) take their light or dark from
 * the window, not from this store, so without this a Dark choice on a light
 * phone leaves a light tab bar under a dark page.
 *
 * `"system"` only lets go of a choice the kit itself made. It never clears on
 * its own, so an app that calls `Appearance.setColorScheme` keeps its override.
 *
 * Android is left out: the status bar icons are set by `StatusBar` and the
 * native tab bar takes its colors from the theme, while an override there
 * changes the activity's configuration and can restart it.
 */
function applyNativeTheme(theme: ThemePreference): void {
  if (Platform.OS !== "ios") return;
  if (theme === "system") {
    if (nativeThemeOverride === null) return;
    nativeThemeOverride = null;
    Appearance.setColorScheme?.("unspecified");
    return;
  }
  nativeThemeOverride = theme;
  Appearance.setColorScheme?.(theme);
}

export const useThemeStore = create<ThemeStore>((set) => ({
  userTheme: "system",
  userContrast: "system",
  // "standard" at boot for the same reason `systemTheme` boots as "light".
  systemContrast: "standard",
  // Always start with "light" so a web app's first render matches the HTML
  // shell that was rendered in Node at export time (no `window`, no storage).
  // Real values arrive from `syncThemeFromEnvironment()` after mount; a host
  // app's pre-boot script paints the correct background in the meantime.
  systemTheme: "light",

  // False until persistence has been read.
  hasLoadedTheme: false,

  // No overrides by default: the package renders with its built-in palette
  // until a host app calls `setColors`.
  colorOverrides: {},

  // Same contract as `colorOverrides`: the package renders with its bundled
  // faces until a host app calls `setFonts`.
  fontOverrides: {},

  // And again for shape: package geometry until a host app calls `setShape`.
  shapeOverrides: {},

  // And for component treatments: the package's (Refined) until set.
  treatmentOverrides: {},

  serifPreset: "georgia",

  sansPreset: defaultSansPreset,

  setSansPreset: (preset) => {
    set({ sansPreset: preset ?? defaultSansPreset });
  },

  setSerifPreset: (preset) => {
    set({ serifPreset: preset ?? "georgia" });
  },

  setColors: (overrides) => {
    set({ colorOverrides: overrides ?? {} });
  },

  setFonts: (overrides) => {
    set({ fontOverrides: overrides ?? {} });
  },

  setShape: (overrides) => {
    set({ shapeOverrides: overrides ?? {} });
  },

  setTreatments: (overrides) => {
    set({ treatmentOverrides: overrides ?? {} });
  },

  setTheme: (theme) => {
    // Before `getSystemTheme()` below: with the override gone that read is the
    // phone's own theme, or still the override's until iOS has updated the
    // window, and then the change event brings the phone's.
    applyNativeTheme(theme);
    set({
      userTheme: theme,
      hasLoadedTheme: true,
      ...(theme === "system" ? { systemTheme: getSystemTheme() } : {}),
    });
    // Save directly when setting theme
    if (Platform.OS !== "web") {
      AsyncStorage.setItem(THEME_KEY, theme).catch(() => {
        // Silently fail if storage is not available
      });
      return;
    }
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem(THEME_KEY, theme);
    }
  },

  setSystemTheme: (theme) => {
    set({ systemTheme: theme });
  },

  setContrast: (contrast) => {
    set({ userContrast: contrast });
    if (contrast === "system") {
      // Web reads synchronously; native resolves the promise into the store.
      if (Platform.OS === "web") set({ systemContrast: getSystemContrast() });
      else readNativeContrast();
    }
    if (Platform.OS !== "web") {
      AsyncStorage.setItem(CONTRAST_KEY, contrast).catch(() => {
        // Silently fail if storage is not available
      });
      return;
    }
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem(CONTRAST_KEY, contrast);
    }
  },

  setSystemContrast: (contrast) => {
    set({ systemContrast: contrast });
  },

  loadTheme: () => {
    if (Platform.OS !== "web") {
      // Both preferences are read before `hasLoadedTheme` flips, so a host
      // waiting on it never paints with one still at its default.
      Promise.all([
        AsyncStorage.getItem(THEME_KEY).catch(() => null),
        AsyncStorage.getItem(CONTRAST_KEY).catch(() => null),
      ]).then(([savedTheme, savedContrast]) => {
        if (savedTheme && isThemePreference(savedTheme)) {
          applyNativeTheme(savedTheme);
          set({ userTheme: savedTheme });
        }
        if (savedContrast && isContrastPreference(savedContrast)) {
          set({ userContrast: savedContrast });
        }
      }).catch(() => {
        // Use defaults if loading fails
      }).finally(() => {
        set({ hasLoadedTheme: true });
      });
      return;
    }
    if (typeof window !== "undefined" && window.localStorage) {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved && isThemePreference(saved)) {
        set({ userTheme: saved });
      }
      const savedContrast = localStorage.getItem(CONTRAST_KEY);
      if (savedContrast && isContrastPreference(savedContrast)) {
        set({ userContrast: savedContrast });
      }
    }
    set({ hasLoadedTheme: true });
  }
}));

// The OS listeners are shared: one subscription (color scheme and contrast
// together) however many callers hold it, removed when the last holder
// releases. Each `startSystemThemeListener()` call takes a hold and gets its
// own release.
let systemThemeSubscription: { remove: () => void } | null = null;
let systemThemeHolds = 0;

export function syncSystemTheme(): void {
  const state = useThemeStore.getState();
  if (nativeThemeOverride === null) state.setSystemTheme(getSystemTheme());
  if (Platform.OS === "web") state.setSystemContrast(getSystemContrast());
  else readNativeContrast();
}

/** Subscribe to a media query's changes with the `addListener` fallback for old Safari. */
function subscribeToMediaQuery(query: string, onChange: (matches: boolean) => void): { remove: () => void } {
  const mediaQuery = window.matchMedia(query);
  const listener = () => onChange(mediaQuery.matches);

  if (typeof mediaQuery.addEventListener === "function") {
    mediaQuery.addEventListener("change", listener);
    return { remove: () => mediaQuery.removeEventListener("change", listener) };
  }
  mediaQuery.addListener(listener);
  return { remove: () => mediaQuery.removeListener(listener) };
}

function subscribeToSystemContrast(): { remove: () => void } | null {
  const accessors = nativeContrastAccessors();
  if (!accessors) return null;
  try {
    const subscription = (AccessibilityInfo as unknown as {
      addEventListener?: (event: string, handler: (enabled: boolean) => void) => { remove: () => void } | undefined;
    }).addEventListener?.(accessors.event, (enabled) => {
      useThemeStore.getState().setSystemContrast(enabled ? "more" : "standard");
    });
    return subscription ?? null;
  } catch {
    return null;
  }
}

function subscribeToSystemTheme(): { remove: () => void } {
  if (canMatchMedia()) {
    const subscriptions = [
      subscribeToMediaQuery("(prefers-color-scheme: dark)", (dark) => {
        useThemeStore.getState().setSystemTheme(dark ? "dark" : "light");
      }),
      subscribeToMediaQuery(MORE_CONTRAST_QUERY, (more) => {
        useThemeStore.getState().setSystemContrast(more ? "more" : "standard");
      }),
    ];
    return { remove: () => subscriptions.forEach((subscription) => subscription.remove()) };
  }

  const appearance = Appearance.addChangeListener(({ colorScheme }) => {
    // While the kit holds an override, `Appearance` reports that, not the phone.
    if (nativeThemeOverride !== null) return;
    useThemeStore.getState().setSystemTheme(colorScheme === "dark" ? "dark" : "light");
  });
  const contrast = subscribeToSystemContrast();
  return {
    remove: () => {
      appearance.remove();
      contrast?.remove();
    },
  };
}

/**
 * Keep `systemTheme` and `systemContrast` following the OS (`prefers-color-scheme`
 * and `prefers-contrast` on web; `Appearance` and the Increase Contrast /
 * high text contrast accessibility settings on iOS / Android). The first
 * holder reads the current values and attaches the listeners; later calls
 * share them.
 *
 * Returns this caller's release: once every holder has released, the
 * listeners are removed. Calling a release again is a no-op, so an effect
 * cleanup that runs twice can't drop another caller's hold. On native the
 * package holds the listeners for the app's lifetime (see the module-load
 * init below), so an app's release never stops OS tracking there.
 */
export function startSystemThemeListener(): () => void {
  systemThemeHolds += 1;
  if (systemThemeHolds === 1) {
    syncSystemTheme();
    systemThemeSubscription = subscribeToSystemTheme();
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    systemThemeHolds -= 1;
    if (systemThemeHolds === 0) {
      systemThemeSubscription?.remove();
      systemThemeSubscription = null;
    }
  };
}

/**
 * Single entry point for host apps to populate the store from the
 * environment: the OS color-scheme and contrast listeners plus the persisted
 * preferences.
 *
 * Web apps call it once, from a top-level `useEffect` (never during render or
 * at module scope — see below), and return its result as the cleanup:
 * `useEffect(() => syncThemeFromEnvironment(), [])`. Safe to call more than
 * once (StrictMode's double effects, two roots): every call shares the one
 * OS listener, re-reads the persisted preference, and returns its own
 * cleanup, which releases only that call's hold on the listener.
 *
 * The listener starts BEFORE `loadTheme()` on purpose: reading the real OS
 * scheme first means a `system` user resolves straight from the boot-default
 * "light" to their actual scheme in one commit.
 */
export function syncThemeFromEnvironment(): () => void {
  const release = startSystemThemeListener();
  useThemeStore.getState().loadTheme();
  return release;
}

// Native can read persistence at module load, so keep the historical
// auto-init behavior there, with a hold on the OS listener that is never
// released. On web the host app must call `syncThemeFromEnvironment()` from a
// top-level `useEffect`: web bundles are also evaluated in Node when
// `expo export` renders the HTML shell, where `window`/`localStorage` don't
// exist, and reading them during the browser's first render would disagree
// with the markup being hydrated.
if (Platform.OS !== "web") {
  useThemeStore.getState().loadTheme();
  startSystemThemeListener();
}
