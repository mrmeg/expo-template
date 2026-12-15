import React from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useForm } from "react-hook-form";
import { colors } from "@mrmeg/expo-ui/constants";
import {
  ScreenBackdropContext,
  ScreenChromeContext,
  applyLook,
  lumenLook,
  refinedLook,
  useThemeStore,
} from "@mrmeg/expo-ui/state";
import { ScreenGlow } from "@/client/components/ScreenGlow";
import { ChatScreen, type ChatMessage } from "@/client/templates/chat/Screen";
import { FormScreen } from "@/client/templates/form/Screen";
import * as mainStackScreens from "../mainStackScreens";
import * as headerModule from "../NativeAutoHideHeader";
import { createNativeHeaderRegistry } from "../nativeHeaderStore";

const { NativeAutoHideHeader, NATIVE_HEADER_BAR_HEIGHT } = headerModule;

function loadNativeHeaderScroll() {
  return require("@/client/lib/navigation/nativeHeaderScroll") as typeof import("@/client/lib/navigation/nativeHeaderScroll");
}

const IPHONE_INSETS = { top: 47, bottom: 34, left: 0, right: 0 };
const HEADER_INSET = IPHONE_INSETS.top + NATIVE_HEADER_BAR_HEIGHT;

const sampleMessages: ChatMessage[] = [
  { id: "1", text: "Oldest message", timestamp: new Date(2026, 11, 9, 9, 0), isMine: false },
  { id: "2", text: "Newest message", timestamp: new Date(2026, 11, 9, 12, 0), isMine: true },
];

function scrollEvent(y: number, contentHeight = 2000, viewportHeight = 844) {
  return {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 390, height: contentHeight },
      layoutMeasurement: { width: 390, height: viewportHeight },
    },
  };
}

type JsonNode = { type?: string; props?: Record<string, unknown>; children?: unknown[] };

function findJsonNode(node: unknown, predicate: (entry: JsonNode) => boolean): JsonNode | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findJsonNode(child, predicate);
      if (hit) return hit;
    }
    return null;
  }
  const entry = node as JsonNode;
  if (predicate(entry)) return entry;
  if (Array.isArray(entry.children)) {
    for (const child of entry.children) {
      const hit = findJsonNode(child, predicate);
      if (hit) return hit;
    }
  }
  return null;
}

function FormHarness() {
  const form = useForm({ defaultValues: { name: "" } });
  return (
    <FormScreen
      form={form}
      onSubmit={jest.fn()}
      submitLabel="Save"
      steps={[
        {
          title: "Personal Info",
          fields: ["name"],
          content: () => <Text>Step 1 fields</Text>,
        },
      ]}
    />
  );
}

describe("iOS native header fault regressions (F1–F5)", () => {
  afterEach(async () => {
    await cleanup();
    applyLook(refinedLook);
    useThemeStore.getState().setTheme("light");
  });

  it("F1: ChatScreen route is pinned, pins header backdrop on mount, and clears oldest message below header", async () => {
    const pinnedRoutes = (mainStackScreens as { NATIVE_HEADER_PINNED_BACKDROP_ROUTES?: Set<string> })
      .NATIVE_HEADER_PINNED_BACKDROP_ROUTES;
    expect(pinnedRoutes?.has("(demos)/screen-chat")).toBe(true);

    const { NativeHeaderScrollProvider, createNativeHeaderRouteMotion } = loadNativeHeaderScroll();
    const motion = createNativeHeaderRouteMotion(false, NATIVE_HEADER_BAR_HEIGHT, IPHONE_INSETS.top);
    const tree = await render(
      <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
        <NativeHeaderScrollProvider motion={motion}>
          <ScreenChromeContext.Provider value={{ headerInset: HEADER_INSET }}>
            <ChatScreen messages={sampleMessages} onSend={jest.fn()} />
          </ScreenChromeContext.Provider>
        </NativeHeaderScrollProvider>
      </SafeAreaInsetsContext.Provider>,
    );

    // ChatScreen pins the backdrop even if mounted outside the static route set.
    expect(motion.pinnedBackdrop.value).toBe(true);
    expect(motion.backdropOpacity.value).toBe(1);
    expect(motion.hidden.value).toBe(false);

    // Because ChatScreen's FlatList is inverted, visual top clearance is paddingBottom on contentContainerStyle.
    const scrollNode = findJsonNode(
      tree.toJSON(),
      (entry) => entry.type === "RCTScrollView" && entry.props?.inverted === true,
    );
    expect(scrollNode).not.toBeNull();
    const contentStyle = StyleSheet.flatten(scrollNode?.props?.contentContainerStyle as never) as {
      paddingBottom?: number;
    };
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(HEADER_INSET);
  });

  it("F2: automatic-inset scroll view moves header 1:1 from first point past resting -insets.top", async () => {
    const { NativeHeaderScrollProvider, NativeHeaderScrollView } = loadNativeHeaderScroll();
    const registry = createNativeHeaderRegistry();
    const motion = registry.getMotion("explore-1");

    await render(
      <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
        <NativeHeaderScrollProvider motion={motion} isTabRoute>
          <NativeAutoHideHeader
            options={{ title: "Explore" }}
            route={{ key: "explore-1", name: "(tabs)" }}
            navigation={{ goBack: jest.fn() }}
            registry={registry}
          />
          <NativeHeaderScrollView
            testID="explore-scroll"
            contentInsetAdjustmentBehavior="automatic"
          >
            <Text>Search the library…</Text>
          </NativeHeaderScrollView>
        </NativeHeaderScrollProvider>
      </SafeAreaInsetsContext.Provider>,
    );

    const scrollView = screen.getByTestId("explore-scroll");

    // Resting at top on iOS with automatic insets: contentOffset.y = -47.
    await act(async () => {
      fireEvent.scroll(scrollView, scrollEvent(-47));
    });
    expect(motion.translateY.value).toBe(0);
    expect(motion.backdropOpacity.value).toBe(0);

    // First frame of 120 Hz fast flick (17 pt down -> raw y = -30, STILL negative):
    // header moves -17 pt on the same UI-thread frame so content never crosses the title.
    await act(async () => {
      fireEvent.scroll(scrollView, scrollEvent(-30));
    });
    expect(motion.clampedY.value).toBe(17);
    expect(motion.translateY.value).toBe(-17);

    // Second frame (33 pt down -> raw y = -14): header moves -33 pt.
    await act(async () => {
      fireEvent.scroll(scrollView, scrollEvent(-14));
    });
    expect(motion.translateY.value).toBe(-33);

    // Third frame (50 pt down -> raw y = +3): latched hidden with backdrop pre-armed at 1.
    await act(async () => {
      fireEvent.scroll(scrollView, scrollEvent(3));
    });
    expect(motion.hidden.value).toBe(true);
    expect(motion.backdropOpacity.value).toBe(1);
  });

  it("F4: ScreenGlow inside an iOS ScrollView counter-translates 1:1 on pull past top, while stationary glows stay fixed", async () => {
    applyLook(lumenLook);
    useThemeStore.getState().setTheme("dark");

    const { NativeHeaderScrollProvider, NativeHeaderScrollView, createNativeHeaderRouteMotion } =
      loadNativeHeaderScroll();
    const motion = createNativeHeaderRouteMotion(false, NATIVE_HEADER_BAR_HEIGHT, IPHONE_INSETS.top);

    const { rerender } = await render(
      <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
        <NativeHeaderScrollProvider motion={motion} isTabRoute>
          <NativeHeaderScrollView
            testID="glow-scroll"
            contentInsetAdjustmentBehavior="automatic"
          >
            <ScreenGlow />
            <Text>Body</Text>
          </NativeHeaderScrollView>
        </NativeHeaderScrollProvider>
      </SafeAreaInsetsContext.Provider>,
    );

    const scrollView = screen.getByTestId("glow-scroll");

    // Pull past the top by 200 pt on Explore (raw y = -47 - 200 = -247).
    await act(async () => {
      fireEvent.scroll(scrollView, scrollEvent(-247));
    });
    await rerender(
      <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
        <NativeHeaderScrollProvider motion={motion} isTabRoute>
          <NativeHeaderScrollView
            testID="glow-scroll"
            contentInsetAdjustmentBehavior="automatic"
          >
            <ScreenGlow />
            <Text>Body</Text>
          </NativeHeaderScrollView>
        </NativeHeaderScrollProvider>
      </SafeAreaInsetsContext.Provider>,
    );

    const glowStyle = StyleSheet.flatten(
      screen.getByTestId("screen-glow", { includeHiddenElements: true }).props.style,
    ) as { transform?: Array<{ translateY?: number }> };
    expect(glowStyle.transform).toEqual([{ translateY: -200 }]);

    // Stationary ScreenGlow (outside ScrollView, e.g. FlatList / FormScreen) does NOT counter-translate.
    await cleanup();
    await render(
      <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
        <NativeHeaderScrollProvider motion={motion}>
          <View>
            <ScreenGlow />
          </View>
        </NativeHeaderScrollProvider>
      </SafeAreaInsetsContext.Provider>,
    );
    const stationaryStyle = StyleSheet.flatten(
      screen.getByTestId("screen-glow", { includeHiddenElements: true }).props.style,
    ) as { transform?: unknown };
    expect(stationaryStyle.transform).toBeUndefined();
  });

  it("F4: FormScreen mounts its ambient backdrop outside the ScrollView so rubber-banding never pulls it down", async () => {
    const backdrop = <Text testID="form-backdrop-probe">glow</Text>;
    const tree = await render(
      <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
        <ScreenBackdropContext.Provider value={backdrop}>
          <ScreenChromeContext.Provider value={{ headerInset: HEADER_INSET }}>
            <FormHarness />
          </ScreenChromeContext.Provider>
        </ScreenBackdropContext.Provider>
      </SafeAreaInsetsContext.Provider>,
    );

    const probe = screen.getByTestId("form-backdrop-probe");
    // Walk ancestors of the backdrop probe: none should be a ScrollView.
    let node: { type?: unknown; parent?: unknown } | null = probe.parent as {
      type?: unknown;
      parent?: unknown;
    } | null;
    const ancestorTypes: string[] = [];
    while (node) {
      if (typeof node.type === "string") ancestorTypes.push(node.type);
      node = (node.parent as typeof node) ?? null;
    }
    expect(ancestorTypes).not.toContain("RCTScrollView");
    expect(tree.getByText("Personal Info")).toBeTruthy();
  });

  it("F5: Lumen (glass) uses blur + >=90% surface fill on the hidden status-bar veil in light and dark, while Refined stays solid", async () => {
    for (const scheme of ["light", "dark"] as const) {
      useThemeStore.getState().setTheme(scheme);

      applyLook(lumenLook);
      const lumenRegistry = createNativeHeaderRegistry();
      await render(
        <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
          <NativeAutoHideHeader
            options={{ title: "Explore" }}
            route={{ key: `lumen-${scheme}`, name: "(tabs)" }}
            navigation={{ goBack: jest.fn() }}
            registry={lumenRegistry}
          />
        </SafeAreaInsetsContext.Provider>,
      );

      // Scroll down past barHeight so header hides and the status-bar veil is visible (opacity 1).
      await act(async () => {
        lumenRegistry.reportScroll(`lumen-${scheme}`, { y: 240, maxY: 1600 });
      });

      const veilStyle = StyleSheet.flatten(
        screen.getByTestId("native-header-status-veil").props.style,
      ) as { opacity?: number };
      expect(veilStyle.opacity).toBe(1);
      expect(screen.getByTestId("native-header-status-veil-blur")).toBeTruthy();

      const fillStyle = StyleSheet.flatten(
        screen.getByTestId("native-header-status-veil-fill").props.style,
      ) as { backgroundColor?: string };
      expect(fillStyle.backgroundColor).toContain(String(headerModule.STATUS_BAR_VEIL_GLASS_BLUR_ALPHA));

      const fadeStyle = StyleSheet.flatten(
        screen.getByTestId("native-header-status-veil-fade").props.style,
      ) as { height?: number; backgroundImage?: string };
      expect(fadeStyle.height).toBeGreaterThanOrEqual(8);
      expect(fadeStyle.height).toBeLessThanOrEqual(12);
      expect(fadeStyle.backgroundImage).toContain("linear-gradient");
      await cleanup();

      applyLook(refinedLook);
      const refinedRegistry = createNativeHeaderRegistry();
      await render(
        <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
          <NativeAutoHideHeader
            options={{ title: "Explore" }}
            route={{ key: `refined-${scheme}`, name: "(tabs)" }}
            navigation={{ goBack: jest.fn() }}
            registry={refinedRegistry}
          />
        </SafeAreaInsetsContext.Provider>,
      );

      await act(async () => {
        refinedRegistry.reportScroll(`refined-${scheme}`, { y: 240, maxY: 1600 });
      });

      // Under Refined, no blur in the status-bar veil bar — solid page surface colour.
      expect(screen.queryByTestId("native-header-status-veil-blur")).toBeNull();
      const refinedFill = StyleSheet.flatten(
        screen.getByTestId("native-header-status-veil-fill").props.style,
      ) as { backgroundColor?: string };
      expect(refinedFill.backgroundColor).toBeTruthy();
      expect(refinedFill.backgroundColor).not.toContain("rgba");
      await cleanup();
    }
  });

  // Android draws no blur behind the header, so any see-through fill leaves
  // the words under it sharp enough to read.
  it.each(["light", "dark"] as const)("F5: Lumen on Android is opaque behind the title and the clock (%s)", async (scheme) => {
    const originalOS = Platform.OS;
    Platform.OS = "android";
    useThemeStore.getState().setTheme(scheme);
    applyLook(lumenLook);
    try {
      await render(
        <SafeAreaInsetsContext.Provider value={IPHONE_INSETS}>
          <NativeAutoHideHeader
            options={{ title: "Chat" }}
            route={{ key: `android-${scheme}`, name: "chat" }}
            navigation={{ goBack: jest.fn() }}
            registry={createNativeHeaderRegistry()}
          />
        </SafeAreaInsetsContext.Provider>,
      );
      const fill = (testID: string) =>
        (StyleSheet.flatten(screen.getByTestId(testID).props.style) as { backgroundColor?: string }).backgroundColor;
      const surface = colors[scheme].colors.background;
      expect(fill("native-header-backdrop-fill")).toBe(surface);
      expect(fill("native-header-status-veil-fill")).toBe(surface);
    } finally {
      Platform.OS = originalOS;
    }
  });
});
