import { useEffect } from "react";
import { Platform } from "react-native";
import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { applyLook, lumenLook, refinedLook, type Look } from "@mrmeg/expo-ui/state";

/** The storage key, on both backends. */
export const APP_STYLE_STORAGE_KEY = "app-style";

/**
 * The app's base look, chosen under Settings → Style: Refined (default, the
 * kit's flat defaults) or Lumen (Refined with glass chrome and a faint ambient
 * glow in the accent color). A look previewed from the Looks section sits on
 * top of it and hands back to it (`client/showcase/looks/lookSession.ts`).
 */
export type AppStyle = "refined" | "lumen";

export const DEFAULT_APP_STYLE: AppStyle = "refined";

export const APP_STYLES: readonly { value: AppStyle; look: Look }[] = [
  { value: "refined", look: refinedLook },
  { value: "lumen", look: lumenLook },
];

export function lookForAppStyle(style: AppStyle): Look {
  return style === "lumen" ? lumenLook : refinedLook;
}

function parseStored(raw: string | null): AppStyle | null {
  return raw === "refined" || raw === "lumen" ? raw : null;
}

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

async function readStored(): Promise<string | null> {
  try {
    if (Platform.OS !== "web") return await AsyncStorage.getItem(APP_STYLE_STORAGE_KEY);
    return hasLocalStorage() ? localStorage.getItem(APP_STYLE_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function persist(style: AppStyle): void {
  if (Platform.OS !== "web") {
    AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, style).catch(() => {});
    return;
  }
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(APP_STYLE_STORAGE_KEY, style);
    } catch {
      // Quota or privacy mode: the in-memory choice still holds.
    }
  }
}

type AppStyleStore = {
  style: AppStyle;
  /** True once `loadStyle()` has read persistence; the theme store boots on Refined for SSR parity, then applies `style` on mount. */
  hasLoadedStyle: boolean;
  setStyle: (style: AppStyle) => void;
  loadStyle: () => Promise<void>;
};

export const useAppStyleStore = create<AppStyleStore>((set) => ({
  style: DEFAULT_APP_STYLE,
  hasLoadedStyle: false,
  setStyle: (style) => {
    set({ style, hasLoadedStyle: true });
    persist(style);
  },
  loadStyle: async () => {
    const stored = parseStored(await readStored());
    set((state) => ({ style: stored ?? state.style, hasLoadedStyle: true }));
  },
}));

/** The base look now: what a look preview restores when it lets go. */
export function currentAppLook(): Look {
  return lookForAppStyle(useAppStyleStore.getState().style);
}

/**
 * Load the saved style and keep the theme store on it. Call once, from the
 * root layout. On web the read waits for an effect, so the first render is
 * Refined on the server and the client alike and hydration matches; a saved
 * Lumen then applies (its glass and glow draw only on the client).
 */
export function useAppStyle(): void {
  const style = useAppStyleStore((s) => s.style);
  const hasLoadedStyle = useAppStyleStore((s) => s.hasLoadedStyle);

  useEffect(() => {
    if (!useAppStyleStore.getState().hasLoadedStyle) {
      void useAppStyleStore.getState().loadStyle();
    }
  }, []);

  useEffect(() => {
    // The theme store boots on Refined, so a Refined app applies nothing.
    if (!hasLoadedStyle || style === appliedStyle) return;
    appliedStyle = style;
    applyLook(lookForAppStyle(style));
  }, [style, hasLoadedStyle]);
}

/** The style last put on the theme store; the store boots on Refined. */
let appliedStyle: AppStyle = "refined";
