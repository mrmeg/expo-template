/**
 * The tabs share one native header. These tests mount two tab pages on one
 * header motion, as the tab navigator does, and replay the scroll events the
 * platform sends.
 */
import React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { NATIVE_HEADER_BAR_HEIGHT } from "../NativeAutoHideHeader";

// test/setup.ts stubs `useFocusEffect` to nothing; here focus is the subject.
jest.mock("expo-router", () => {
  const React_ = jest.requireActual("react");
  const Focused = React_.createContext(true);
  return {
    __Focused: Focused,
    useFocusEffect: (effect: () => void | (() => void)) => {
      const focused = React_.useContext(Focused);
      React_.useEffect(() => (focused ? effect() : undefined), [focused, effect]);
    },
  };
});

const { __Focused: Focused } = require("expo-router") as { __Focused: React.Context<boolean> };
const { NativeHeaderScrollProvider, NativeHeaderScrollView, createNativeHeaderRouteMotion, useNativeHeaderScrollRef } =
  require("@/client/lib/navigation/nativeHeaderScroll") as typeof import("@/client/lib/navigation/nativeHeaderScroll");

// An iPhone tab: the bottom window inset already counts the tab bar (34 + 49).
const INSETS = { top: 62, bottom: 83, left: 0, right: 0 };

const scrollTo = (testID: string, y: number, contentHeight = 1535.3) =>
  act(async () => {
    fireEvent.scroll(screen.getByTestId(testID), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 402, height: contentHeight },
        layoutMeasurement: { width: 402, height: 874 },
      },
    });
  });

type Tab = "explore" | "settings";

function setUp() {
  const motion = createNativeHeaderRouteMotion(false, NATIVE_HEADER_BAR_HEIGHT, INSETS.top);
  const tree = (current: Tab | null) => (
    <SafeAreaInsetsContext.Provider value={INSETS}>
      <NativeHeaderScrollProvider motion={motion} isTabRoute>
        {(["explore", "settings"] as const).map((tab) => (
          <Focused.Provider key={tab} value={tab === current}>
            <NativeHeaderScrollView testID={tab} contentInsetAdjustmentBehavior="automatic">
              <Text>{tab}</Text>
            </NativeHeaderScrollView>
          </Focused.Provider>
        ))}
      </NativeHeaderScrollProvider>
    </SafeAreaInsetsContext.Provider>
  );
  return { motion, tree };
}

describe("the header the tabs share", () => {
  it("is not hidden by a scroll event from a tab that is off screen", async () => {
    const { motion, tree } = setUp();
    const { rerender } = await render(tree("explore"));
    await scrollTo("explore", 744.3);
    expect(motion.hidden.value).toBe(true);

    await rerender(tree("settings"));
    await act(async () => motion.reveal());
    await scrollTo("settings", -INSETS.top, 900);
    expect(motion.hidden.value).toBe(false);

    // The keyboard closed on Settings, the tab bar came back, and iOS clamped Explore.
    await scrollTo("explore", 661.3);
    expect(motion.hidden.value).toBe(false);
    expect(motion.translateY.value).toBe(0);
  });

  it("keeps ignoring that tab while a page covers both", async () => {
    const { motion, tree } = setUp();
    const { rerender } = await render(tree("explore"));
    await scrollTo("explore", 744.3);
    await rerender(tree("settings"));
    await act(async () => motion.reveal());
    await rerender(tree(null));

    await scrollTo("explore", 661.3);
    expect(motion.hidden.value).toBe(false);
  });

  it("follows the tab again once it is back on screen", async () => {
    const { motion, tree } = setUp();
    const { rerender } = await render(tree("settings"));
    await rerender(tree("explore"));
    await scrollTo("explore", 400);
    expect(motion.hidden.value).toBe(true);
    await scrollTo("explore", 380);
    expect(motion.hidden.value).toBe(false);
  });

  it("follows the mounted scroll view of a screen that registers a second one", async () => {
    // As the Media tab does: a ref for its grid, and the empty state's own scroll view.
    const motion = createNativeHeaderRouteMotion(false, NATIVE_HEADER_BAR_HEIGHT, INSETS.top);
    function MediaLike() {
      useNativeHeaderScrollRef();
      return (
        <NativeHeaderScrollView testID="empty-state" contentInsetAdjustmentBehavior="automatic">
          <Text>Nothing here</Text>
        </NativeHeaderScrollView>
      );
    }
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <NativeHeaderScrollProvider motion={motion} isTabRoute>
          <MediaLike />
        </NativeHeaderScrollProvider>
      </SafeAreaInsetsContext.Provider>,
    );
    await scrollTo("empty-state", 400);
    expect(motion.hidden.value).toBe(true);
  });

  it("holds through a pull past the end of a tab page", async () => {
    const { motion, tree } = setUp();
    await render(tree("explore"));
    await scrollTo("explore", 400);
    // 744.3 is the end at rest; the rest is the pull and its bounce.
    const hidden: boolean[] = [];
    for (const y of [744.3, 790, 830, 800, 760, 744.3]) {
      await scrollTo("explore", y);
      hidden.push(motion.hidden.value);
    }
    expect(hidden).toEqual(Array(6).fill(true));
  });

  it("keeps a shown header while only the space under the content scrolls by", async () => {
    const { motion, tree } = setUp();
    await render(tree("explore"));
    // 661.3 brings the last row into view; the 83 pt after it lie behind the tab bar.
    await scrollTo("explore", 680);
    await act(async () => motion.reveal());
    expect(motion.hidden.value).toBe(false);
    for (const y of [700, 730, 744.3, 790, 744.3]) {
      await scrollTo("explore", y);
      expect(motion.hidden.value).toBe(false);
    }
  });

  it("leaves the top of a short page clear of the header once scrolled", async () => {
    const { motion, tree } = setUp();
    await render(tree("explore"));
    // 799 pt of content: it all fits, and 70 pt of the space kept for the tab bar scrolls.
    for (const y of [-40, -20, 8]) await scrollTo("explore", y, 799);
    expect(motion.hidden.value).toBe(true);

    // Let go halfway up the header's height: it finishes hiding.
    await scrollTo("explore", -INSETS.top, 799);
    await scrollTo("explore", -INSETS.top + 30, 799);
    expect(motion.hidden.value).toBe(false);
    await act(async () => {
      // The stub in test/setup.ts takes every scroll event through `onScroll`.
      fireEvent.scroll(screen.getByTestId("explore"), { nativeEvent: { eventName: "onMomentumScrollEnd" } });
    });
    expect(motion.hidden.value).toBe(true);
  });
});
