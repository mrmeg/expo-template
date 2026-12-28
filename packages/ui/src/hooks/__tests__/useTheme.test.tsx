/**
 * useTheme hook tests
 *
 * Tests the theme hook's color utilities, shadow generation,
 * and contrast calculation functions.
 */

import React from "react";
import { Platform, StyleSheet, type ViewStyle } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { useStyles, useTheme, withAlpha } from "../useTheme";
import { colors } from "../../constants/colors";
import { useThemeStore } from "../../state/themeStore";
import { ThemeColorScope } from "../../state/themeColorScope";

beforeEach(() => {
  useThemeStore.setState({
    userTheme: "system",
    systemTheme: "light",
    // The post-mount steady state, which is what these tests are about.
    hasLoadedTheme: true,
    colorOverrides: {},
    treatmentOverrides: {},
  });
});

describe("useTheme", () => {
  describe("theme object", () => {
    it("returns a theme with expected color keys", async () => {
      const { result } = await renderHook(() => useTheme());
      const { theme } = result.current;

      expect(theme.colors).toBeDefined();
      expect(theme.colors.background).toBeDefined();
      expect(theme.colors.foreground).toBeDefined();
      expect(theme.colors.popover).toBeDefined();
      expect(theme.colors.popoverForeground).toBeDefined();
      expect(theme.colors.primary).toBeDefined();
      expect(theme.colors.accent).toBeDefined();
      expect(theme.colors.destructive).toBeDefined();
      expect(theme.colors.muted).toBeDefined();
      expect(theme.colors.border).toBeDefined();
      expect(theme.colors.input).toBeDefined();
      expect(theme.colors.ring).toBeDefined();
    });

    it("returns a scheme value of light or dark", async () => {
      const { result } = await renderHook(() => useTheme());
      expect(["light", "dark"]).toContain(result.current.scheme);
    });

    it("returns a currentTheme value", async () => {
      const { result } = await renderHook(() => useTheme());
      expect(["system", "light", "dark"]).toContain(result.current.currentTheme);
    });

    it("updates system theme consumers while currentTheme stays system", async () => {
      const { result } = await renderHook(() => useTheme());

      expect(result.current.currentTheme).toBe("system");
      expect(result.current.scheme).toBe("light");

      await act(() => {
        useThemeStore.getState().setSystemTheme("dark");
      });

      expect(result.current.currentTheme).toBe("system");
      expect(result.current.scheme).toBe("dark");
      expect(result.current.theme).toBe(colors.dark);
    });

    it("ignores system theme changes when the user selected an explicit theme", async () => {
      useThemeStore.setState({ userTheme: "light", systemTheme: "light" });

      const { result } = await renderHook(() => useTheme());

      await act(() => {
        useThemeStore.getState().setSystemTheme("dark");
      });

      expect(result.current.currentTheme).toBe("light");
      expect(result.current.scheme).toBe("light");
      expect(result.current.theme).toBe(colors.light);
    });

    it("reads the theme store through one subscription per consumer", async () => {
      const useSyncExternalStore = jest.spyOn(React, "useSyncExternalStore");
      let renders = 0;

      try {
        await renderHook(() => {
          renders += 1;
          return useTheme();
        });

        const storeReads = useSyncExternalStore.mock.calls.filter(
          ([subscribe]) => subscribe === useThemeStore.subscribe
        );
        // One store read per render, not one per field it selects.
        expect(renders).toBeGreaterThan(0);
        expect(storeReads).toHaveLength(renders);
      } finally {
        useSyncExternalStore.mockRestore();
      }
    });

    it("re-renders for the fields it reads and not for other store changes", async () => {
      let renders = 0;
      const { result } = await renderHook(() => {
        renders += 1;
        return useTheme();
      });
      const settled = renders;

      await act(() => {
        useThemeStore.getState().setFonts({ families: { mono: { regular: "Mono" } } });
        useThemeStore.getState().setShape({ button: { borderRadius: 4 } });
      });
      expect(renders).toBe(settled);

      await act(() => {
        useThemeStore.getState().setTheme("dark");
      });
      expect(renders).toBeGreaterThan(settled);
      expect(result.current.scheme).toBe("dark");
      expect(result.current.currentTheme).toBe("dark");

      useThemeStore.getState().setFonts({});
      useThemeStore.getState().setShape({});
    });

    it("keeps helper identities stable across unchanged rerenders", async () => {
      const { result, rerender } = await renderHook(() => useTheme());
      const first = result.current;

      await rerender({});

      expect(result.current.getShadowStyle).toBe(first.getShadowStyle);
      expect(result.current.getFocusRingStyle).toBe(first.getFocusRingStyle);
      expect(result.current.getContrastingColor).toBe(first.getContrastingColor);
      expect(result.current.getContrastRatio).toBe(first.getContrastRatio);
    });

    it("keeps secondary neutral and accent teal across themes", () => {
      expect(colors.light.colors.secondary).toBe("#F5F5F5");
      expect(colors.light.colors.secondaryForeground).toBe("#171717");
      expect(colors.light.colors.accent).toBe("#14b8a6");
      expect(colors.dark.colors.secondary).toBe("#262626");
      expect(colors.dark.colors.secondaryForeground).toBe("#FAFAFA");
      expect(colors.dark.colors.accent).toBe("#2dd4bf");
    });
  });

  describe("color overrides", () => {
    it("returns the base theme by reference when no override is set", async () => {
      const { result } = await renderHook(() => useTheme());
      expect(result.current.theme).toBe(colors.light);
    });

    it("treats an empty per-scheme override as no override (identity preserved)", async () => {
      useThemeStore.setState({ colorOverrides: { light: {} } });
      const { result } = await renderHook(() => useTheme());
      expect(result.current.theme).toBe(colors.light);
    });

    it("merges app-injected colors over the package palette for the active scheme", async () => {
      useThemeStore.setState({ colorOverrides: { light: { primary: "#7575eb" } } });
      const { result } = await renderHook(() => useTheme());

      // Overridden key reflects the app palette...
      expect(result.current.theme.colors.primary).toBe("#7575eb");
      // ...while untouched keys still inherit the package defaults.
      expect(result.current.theme.colors.background).toBe(colors.light.colors.background);
      // The base constant is not mutated.
      expect(colors.light.colors.primary).not.toBe("#7575eb");
    });

    it("applies the override for the resolved scheme only", async () => {
      useThemeStore.setState({
        userTheme: "system",
        systemTheme: "light",
        colorOverrides: { dark: { primary: "#7575eb" } },
      });
      const { result } = await renderHook(() => useTheme());

      // Active scheme is light, so the dark-only override must not apply.
      expect(result.current.theme).toBe(colors.light);

      await act(() => {
        useThemeStore.getState().setSystemTheme("dark");
      });

      expect(result.current.scheme).toBe("dark");
      expect(result.current.theme.colors.primary).toBe("#7575eb");
    });

    it("reacts to setColors at runtime", async () => {
      const { result } = await renderHook(() => useTheme());
      expect(result.current.theme).toBe(colors.light);

      await act(() => {
        useThemeStore.getState().setColors({ light: { primary: "#7575eb" } });
      });

      expect(result.current.theme.colors.primary).toBe("#7575eb");
    });
  });

  describe("scoped color overrides", () => {
    function wrap(scope: React.ComponentProps<typeof ThemeColorScope>["colors"]) {
      function Wrapper({ children }: { children: React.ReactNode }) {
        return <ThemeColorScope colors={scope}>{children}</ThemeColorScope>;
      }
      return Wrapper;
    }

    it("applies a scoped override for the active scheme", async () => {
      const { result } = await renderHook(() => useTheme(), {
        wrapper: wrap({ light: { primary: "#ff0000" } }),
      });

      expect(result.current.theme.colors.primary).toBe("#ff0000");
      // Untouched keys still inherit the package defaults.
      expect(result.current.theme.colors.background).toBe(colors.light.colors.background);
    });

    it("scope wins over the global store override", async () => {
      useThemeStore.setState({ colorOverrides: { light: { primary: "#0000ff" } } });

      const { result } = await renderHook(() => useTheme(), {
        wrapper: wrap({ light: { primary: "#ff0000" } }),
      });

      expect(result.current.theme.colors.primary).toBe("#ff0000");
    });

    it("fills in from the store override for keys the scope does not set", async () => {
      useThemeStore.setState({ colorOverrides: { light: { primary: "#0000ff", accent: "#00ff00" } } });

      const { result } = await renderHook(() => useTheme(), {
        wrapper: wrap({ light: { primary: "#ff0000" } }),
      });

      // Scope wins where it sets a key...
      expect(result.current.theme.colors.primary).toBe("#ff0000");
      // ...and the store brand shows through where the scope is silent.
      expect(result.current.theme.colors.accent).toBe("#00ff00");
    });

    it("ignores a scope for the inactive scheme (identity preserved)", async () => {
      // Active scheme is light; a dark-only scope must not apply.
      const { result } = await renderHook(() => useTheme(), {
        wrapper: wrap({ dark: { primary: "#ff0000" } }),
      });

      expect(result.current.theme).toBe(colors.light);
    });

    it("nested scopes merge (inner wins, outer fills in)", async () => {
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <ThemeColorScope colors={{ light: { primary: "#111111", accent: "#222222" } }}>
          <ThemeColorScope colors={{ light: { primary: "#999999" } }}>
            {children}
          </ThemeColorScope>
        </ThemeColorScope>
      );

      const { result } = await renderHook(() => useTheme(), { wrapper });

      expect(result.current.theme.colors.primary).toBe("#999999"); // inner
      expect(result.current.theme.colors.accent).toBe("#222222");  // outer
    });

    it("no scope + no store = base by reference", async () => {
      const { result } = await renderHook(() => useTheme());
      expect(result.current.theme).toBe(colors.light);
    });
  });

  // Web is client-rendered: there is no per-request seed to reconcile with, so
  // store state is the only input on every platform, loaded or not.
  describe("store state is the only source", () => {
    const originalOS = Platform.OS;

    function setPlatform(os: string) {
      Object.defineProperty(Platform, "OS", { configurable: true, value: os });
    }

    afterEach(() => {
      setPlatform(originalOS);
    });

    it("resolves from store state on web before persistence has loaded", async () => {
      setPlatform("web");
      useThemeStore.setState({ userTheme: "dark", hasLoadedTheme: false });

      const { result } = await renderHook(() => useTheme());

      expect(result.current.scheme).toBe("dark");
      expect(result.current.theme).toBe(colors.dark);
      expect(result.current.currentTheme).toBe("dark");
    });

    it("boots light on web with nothing loaded yet (matches the exported shell)", async () => {
      setPlatform("web");
      useThemeStore.setState({ userTheme: "system", systemTheme: "light", hasLoadedTheme: false });

      const { result } = await renderHook(() => useTheme());

      expect(result.current.scheme).toBe("light");
    });

    it("follows the store once persistence resolves", async () => {
      setPlatform("web");
      useThemeStore.setState({ userTheme: "system", systemTheme: "light", hasLoadedTheme: false });

      const { result } = await renderHook(() => useTheme());
      expect(result.current.scheme).toBe("light");

      // syncThemeFromEnvironment()'s loadTheme() found "dark" persisted.
      await act(() => {
        useThemeStore.setState({ userTheme: "dark", hasLoadedTheme: true });
      });

      expect(result.current.scheme).toBe("dark");
      expect(result.current.theme).toBe(colors.dark);
    });
  });

  describe("getShadowStyle", () => {
    it("returns an object for each shadow type", async () => {
      const { result } = await renderHook(() => useTheme());
      const types = [
        "base",
        "soft",
        "sharp",
        "subtle",
        "elevated",
        "glow",
        "glass",
        "card",
        "cardHover",
        "cardSubtle",
      ] as const;

      types.forEach((type) => {
        const style = result.current.getShadowStyle(type);
        expect(typeof style).toBe("object");
      });
    });

    it("returns CSS boxShadow on web platform", async () => {
      const originalOS = Platform.OS;
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "web",
      });

      const { result } = await renderHook(() => useTheme());
      const style = result.current.getShadowStyle("base") as Record<string, unknown>;

      expect(style.boxShadow).toEqual(expect.stringContaining("rgba"));

      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
    });

    // Count layers by matching whole `<x>px <y>px <blur>px rgba(...)` chunks
    // instead of splitting on ", " — rgba() itself contains commas.
    function countLayers(boxShadow: string): number {
      return (boxShadow.match(/-?\d+px -?\d+px -?\d+px rgba\([^)]+\)/g) ?? []).length;
    }

    it("emits a dual-layer boxShadow (contact + ambient) for soft-shadow presets", async () => {
      // `subtle` is dual-layer under the "layered" elevation treatment only.
      useThemeStore.setState({ treatmentOverrides: { elevation: "layered" } });
      const { result } = await renderHook(() => useTheme());
      const dualLayerTypes = [
        "subtle",
        "base",
        "soft",
        "card",
        "cardSubtle",
        "cardHover",
        "elevated",
        "glass",
      ] as const;

      dualLayerTypes.forEach((type) => {
        const style = result.current.getShadowStyle(type) as Record<string, unknown>;
        expect(countLayers(style.boxShadow as string)).toBe(2);
      });
    });

    it("keeps sharp and glow as single-layer shadows", async () => {
      const { result } = await renderHook(() => useTheme());

      const sharp = result.current.getShadowStyle("sharp") as Record<string, unknown>;
      const glow = result.current.getShadowStyle("glow") as Record<string, unknown>;

      expect(countLayers(sharp.boxShadow as string)).toBe(1);
      expect(countLayers(glow.boxShadow as string)).toBe(1);
    });

    it("orders the ambient layer with a larger blur and lower opacity than the contact layer", async () => {
      const { result } = await renderHook(() => useTheme());
      const style = result.current.getShadowStyle("base") as Record<string, unknown>;
      const [contact, ambient] = (style.boxShadow as string).split(/,\s*(?=-?\d+px)/);

      const parseLayer = (layer: string) => {
        const [, blur, alpha] = layer.match(/^-?\d+px -?\d+px (-?\d+)px rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/)!;
        return { blur: Number(blur), alpha: Number(alpha) };
      };

      const contactLayer = parseLayer(contact);
      const ambientLayer = parseLayer(ambient);

      expect(ambientLayer.blur).toBeGreaterThan(contactLayer.blur);
      expect(ambientLayer.alpha).toBeLessThan(contactLayer.alpha);
    });

    it("keeps glow on the primary accent color, unboosted, in dark mode", async () => {
      useThemeStore.setState({ userTheme: "dark", systemTheme: "dark" });
      const { result } = await renderHook(() => useTheme());

      const style = result.current.getShadowStyle("glow") as Record<string, unknown>;
      expect(style.boxShadow).toEqual(expect.stringContaining("0.4"));
    });

    describe("edge-lit dark presets", () => {
      // These pin the `"layered"` elevation values (the Classic look); the
      // `"hairline"` default has its own tests below.
      const boxShadow = async (
        type: Parameters<ReturnType<typeof useTheme>["getShadowStyle"]>[0],
        scheme: "light" | "dark",
        elevation: "layered" | "hairline" = "layered",
      ) => {
        useThemeStore.setState({ userTheme: scheme, systemTheme: scheme, treatmentOverrides: { elevation } });
        const { result } = await renderHook(() => useTheme());
        return (result.current.getShadowStyle(type) as Record<string, unknown>).boxShadow as string;
      };

      describe("elevation treatment on subtle", () => {
        it('"hairline" (default) is one faint 1px layer in light', async () => {
          expect(await boxShadow("subtle", "light", "hairline")).toBe("0px 1px 2px rgba(0, 0, 0, 0.05)");
          // No override at all resolves to the same thing.
          useThemeStore.setState({ userTheme: "light", systemTheme: "light", treatmentOverrides: {} });
          const { result } = await renderHook(() => useTheme());
          expect((result.current.getShadowStyle("subtle") as Record<string, unknown>).boxShadow).toBe(
            "0px 1px 2px rgba(0, 0, 0, 0.05)"
          );
        });

        it('"hairline" draws no shadow and no inset highlight in dark', async () => {
          useThemeStore.setState({ userTheme: "dark", systemTheme: "dark", treatmentOverrides: {} });
          const { result } = await renderHook(() => useTheme());
          expect(result.current.getShadowStyle("subtle")).toEqual({});
        });

        it('"layered" keeps the dual-layer values and the dark highlight', async () => {
          expect(await boxShadow("subtle", "light", "layered")).toBe(
            "0px 1px 3px rgba(0, 0, 0, 0.08), 0px 2px 8px rgba(0, 0, 0, 0.06)"
          );
          expect(await boxShadow("subtle", "dark", "layered")).toContain("inset 0px 1px 0px");
        });

        it("leaves the other presets alone under hairline", async () => {
          expect(await boxShadow("soft", "light", "hairline")).toBe(await boxShadow("soft", "light", "layered"));
          expect(await boxShadow("elevated", "dark", "hairline")).toBe(await boxShadow("elevated", "dark", "layered"));
        });
      });

      const alphas = (value: string) =>
        [...value.matchAll(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/g)].map((match) => Number(match[1]));

      it("draws subtle as an inset top highlight plus deeper black layers in dark", async () => {
        expect(await boxShadow("subtle", "dark")).toBe(
          "inset 0px 1px 0px rgba(255, 255, 255, 0.05), " +
          "0px 1px 2px rgba(0, 0, 0, 0.4), " +
          "0px 8px 24px rgba(0, 0, 0, 0.35)"
        );
      });

      it("draws soft and elevated with the stronger highlight in dark", async () => {
        expect(await boxShadow("soft", "dark")).toBe(
          "inset 0px 1px 0px rgba(255, 255, 255, 0.06), " +
          "0px 2px 4px rgba(0, 0, 0, 0.45), " +
          "0px 14px 36px rgba(0, 0, 0, 0.45)"
        );
        expect(await boxShadow("elevated", "dark")).toBe(
          "inset 0px 1px 0px rgba(255, 255, 255, 0.06), " +
          "0px 4px 8px rgba(0, 0, 0, 0.5), " +
          "0px 24px 56px rgba(0, 0, 0, 0.55)"
        );
      });

      it("puts the highlight first on every raised preset in dark, and nowhere else", async () => {
        const raised = ["subtle", "soft", "elevated", "card", "cardSubtle", "cardHover", "glass"] as const;
        for (const type of raised) {
          const value = await boxShadow(type, "dark");
          expect(value.startsWith("inset 0px 1px 0px rgba(255, 255, 255, ")).toBe(true);
          expect(value.match(/inset/g)).toHaveLength(1);
        }

        for (const type of ["base", "sharp", "glow"] as const) {
          expect(await boxShadow(type, "dark")).not.toContain("inset");
        }
      });

      it("uses black at real alpha in dark, not the old tripled alpha", async () => {
        const value = await boxShadow("subtle", "dark");
        // The old dark subtle was 0.04 * 3 and 0.03 * 3 (0.12, 0.09).
        expect(alphas(value).slice(1)).toEqual([0.4, 0.35]);
        for (const type of ["subtle", "base", "soft", "card", "cardSubtle", "cardHover", "elevated", "glass"] as const) {
          for (const alpha of alphas(await boxShadow(type, "dark"))) {
            expect(alpha).toBeGreaterThan(0);
            expect(alpha).toBeLessThanOrEqual(1);
          }
        }
      });

      it("has no highlight in light and roughly doubles the old alpha", async () => {
        for (const type of ["subtle", "base", "soft", "card", "cardSubtle", "cardHover", "elevated", "glass"] as const) {
          expect(await boxShadow(type, "light")).not.toContain("inset");
        }
        expect(await boxShadow("subtle", "light")).toBe(
          "0px 1px 3px rgba(0, 0, 0, 0.08), 0px 2px 8px rgba(0, 0, 0, 0.06)"
        );
        expect(await boxShadow("soft", "light")).toBe(
          "0px 4px 10px rgba(0, 0, 0, 0.1), 0px 8px 20px rgba(0, 0, 0, 0.06)"
        );
        expect(await boxShadow("elevated", "light")).toBe(
          "0px 16px 48px rgba(0, 0, 0, 0.16), 0px 32px 96px rgba(0, 0, 0, 0.1)"
        );
      });

      it("keeps sharp at its original alphas in both schemes", async () => {
        expect(await boxShadow("sharp", "light")).toBe("0px 1px 1px rgba(0, 0, 0, 0.15)");
        expect(await boxShadow("sharp", "dark")).toBe("0px 1px 1px rgba(0, 0, 0, 0.45)");
      });

      it("keeps each dark preset's layers larger than its light layers", async () => {
        for (const type of ["subtle", "soft", "elevated"] as const) {
          const light = alphas(await boxShadow(type, "light"));
          const dark = alphas(await boxShadow(type, "dark")).slice(1);
          dark.forEach((alpha, index) => expect(alpha).toBeGreaterThan(light[index]));
        }
      });
    });
  });

  describe("useStyles", () => {
    it("passes withAlpha into the style factory context", async () => {
      const { result } = await renderHook(() =>
        useStyles(({ theme, spacing, withAlpha }) => ({
          card: {
            backgroundColor: withAlpha(theme.colors.primary, 0.08),
            padding: spacing.sm,
          },
        }))
      );

      const cardStyle: ViewStyle = StyleSheet.flatten(result.current.styles.card) ?? {};

      expect(cardStyle.backgroundColor).toBe(result.current.withAlpha(result.current.theme.colors.primary, 0.08));
      expect(cardStyle.padding).toBe(result.current.spacing.sm);
    });
  });

  describe("getFocusRingStyle", () => {
    it("returns CSS focus ring on web platform", async () => {
      const originalOS = Platform.OS;
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "web",
      });

      const { result } = await renderHook(() => useTheme());
      const style = result.current.getFocusRingStyle() as Record<string, unknown>;

      try {
        // "soft" (default): a 3px ring halo at 50%, no background gap.
        const soft = result.current.getFocusRingStyle() as Record<string, unknown>;
        expect(soft.boxShadow).toBe(`0 0 0 3px ${withAlpha(colors.light.colors.ring, 0.5)}`);
        expect(soft.boxShadow).not.toContain(colors.light.colors.background);
        // In place of the browser's own outline, and visible in forced colors.
        expect(soft).toMatchObject({ outlineStyle: "solid", outlineWidth: 2, outlineColor: "transparent" });
        // The offset argument is for "offset" only.
        expect((result.current.getFocusRingStyle(4) as Record<string, unknown>).boxShadow).toBe(soft.boxShadow);
      } finally {
        Object.defineProperty(Platform, "OS", {
          configurable: true,
          value: originalOS,
        });
      }
    });

    it.each([
      // teal700 on white: 2.14:1 at 50%, 3.07:1 at 70%.
      ["raises a brand ring that is too light at 50%", "light", "#0F766E", 0.7],
      // teal300 on neutral950: 3.92:1 at 50%.
      ["leaves a brand ring that already reads at 50%", "dark", "#5EEAD4", 0.5],
      // teal500 on white is 2.49:1 when solid: the most it can give.
      ["draws a ring under 3:1 when solid at full strength", "light", "#14B8A6", 1],
      ["stays at 50% for a color it cannot read", "light", "rebeccapurple", 0.5],
    ] as const)("%s", async (_name, scheme, ring, alpha) => {
      const originalOS = Platform.OS;
      const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
      Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
      useThemeStore.setState({ userTheme: scheme, colorOverrides: { [scheme]: { ring } } });

      try {
        const { result } = await renderHook(() => useTheme());
        const style = result.current.getFocusRingStyle() as Record<string, unknown>;
        expect(style.boxShadow).toBe(`0 0 0 3px ${withAlpha(ring, alpha)}`);
      } finally {
        consoleError.mockRestore();
        Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
      }
    });

    it("stays at 50% when an override leaves `background` undefined", async () => {
      const platform = jest.replaceProperty(Platform, "OS", "web");
      useThemeStore.setState({ userTheme: "light", colorOverrides: { light: { ring: "#0F766E", background: undefined } } });

      try {
        const { result } = await renderHook(() => useTheme());
        const style = result.current.getFocusRingStyle() as Record<string, unknown>;
        expect(style.boxShadow).toBe(`0 0 0 3px ${withAlpha("#0F766E", 0.5)}`);
      } finally {
        platform.restore();
      }
    });

    it('keeps the two-band "offset" ring behind the focusRing treatment', async () => {
      const originalOS = Platform.OS;
      Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
      useThemeStore.setState({ treatmentOverrides: { focusRing: "offset" } });

      try {
        const { result } = await renderHook(() => useTheme());
        const style = result.current.getFocusRingStyle() as Record<string, unknown>;
        expect(style.boxShadow).toEqual(expect.stringContaining("0 0 0 2px"));
        expect(style.boxShadow).toEqual(expect.stringContaining("0 0 0 4px"));
        expect(style).toMatchObject({ outlineStyle: "solid", outlineWidth: 2, outlineColor: "transparent" });
        const wide = result.current.getFocusRingStyle(3) as Record<string, unknown>;
        expect(wide.boxShadow).toEqual(expect.stringContaining("0 0 0 3px"));
        expect(wide.boxShadow).toEqual(expect.stringContaining("0 0 0 5px"));
      } finally {
        Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
      }
    });
  });

  describe("withAlpha", () => {
    it("produces valid rgba strings from hex colors", async () => {
      const { result } = await renderHook(() => useTheme());
      const rgba = result.current.withAlpha("#336699", 0.6);

      expect(rgba).toMatch(/^rgba\(\d+,\s*\d+,\s*\d+,\s*0\.6\)$/);
    });

    it("handles full opacity", async () => {
      const { result } = await renderHook(() => useTheme());
      const rgba = result.current.withAlpha("#000000", 1);

      expect(rgba).toMatch(/^rgba\(0,\s*0,\s*0,\s*1\)$/);
    });

    it("handles zero opacity", async () => {
      const { result } = await renderHook(() => useTheme());
      const rgba = result.current.withAlpha("#FFFFFF", 0);

      expect(rgba).toMatch(/^rgba\(255,\s*255,\s*255,\s*0\)$/);
    });
  });

  describe("getContrastRatio", () => {
    it("returns 21 for black vs white", async () => {
      const { result } = await renderHook(() => useTheme());
      const ratio = result.current.getContrastRatio("#000000", "#FFFFFF");

      expect(ratio).toBeCloseTo(21, 0);
    });

    it("returns 1 for identical colors", async () => {
      const { result } = await renderHook(() => useTheme());
      const ratio = result.current.getContrastRatio("#336699", "#336699");

      expect(ratio).toBeCloseTo(1, 0);
    });

    // Two parsers used to hand a color like this back and forth until the stack ran out.
    it.each(["rgb( 1,2,3)", "rgb(1 2 3)", "rgba(10%, 20%, 30%, 1)"])("reads %s as an invalid color", async (color) => {
      const error = jest.spyOn(console, "error").mockImplementation(() => {});
      const { result } = await renderHook(() => useTheme());

      expect(result.current.getContrastRatio(color, "#FFFFFF")).toBe(1);
      expect(result.current.getContrastingColor(color, "#FFFFFF", "#111111")).toBe("#000000");
      expect(result.current.getTextColorForBackground(color)).toBe("light");
      expect(error).toHaveBeenCalled();
    });
  });

  describe("getContrastingColor", () => {
    it("picks the higher-contrast color against a light background", async () => {
      const { result } = await renderHook(() => useTheme());
      const color = result.current.getContrastingColor("#FFFFFF", "#000000", "#EEEEEE");

      expect(color).toBe("#000000");
    });

    it("picks the higher-contrast color against a dark background", async () => {
      const { result } = await renderHook(() => useTheme());
      const color = result.current.getContrastingColor("#000000", "#000000", "#FFFFFF");

      expect(color).toBe("#FFFFFF");
    });
  });

  describe("getTextColorForBackground", () => {
    it("returns 'light' for dark backgrounds", async () => {
      const { result } = await renderHook(() => useTheme());
      const textColor = result.current.getTextColorForBackground("#000000");

      expect(textColor).toBe("light");
    });

    it("returns 'dark' for light backgrounds", async () => {
      const { result } = await renderHook(() => useTheme());
      const textColor = result.current.getTextColorForBackground("#FFFFFF");

      expect(textColor).toBe("dark");
    });
  });
});
