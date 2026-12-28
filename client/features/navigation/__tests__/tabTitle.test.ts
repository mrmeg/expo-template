/**
 * The `(tabs)` stack screen is the only header above the native tab bar, so its
 * title has to follow the focused tab; a fixed "Explore" labelled every tab.
 * Each tab screen calls `useTabHeaderTitle` and the parent stack's options get
 * the tab's label on focus while revealing the auto-hiding stack header.
 */
import React from "react";
import { renderHook } from "@testing-library/react-native";

const mockSetOptions = jest.fn();
jest.mock("expo-router", () => ({
  useNavigation: () => ({ getParent: () => ({ setOptions: mockSetOptions }) }),
  // Run the focus effect as if the screen were focused on mount.
  useFocusEffect: (effect: () => void | (() => void)) => {
    const ReactModule = jest.requireActual("react") as typeof import("react");
    ReactModule.useEffect(() => {
      const cleanup = effect();
      return typeof cleanup === "function" ? cleanup : undefined;
    }, [effect]);
  },
}));

import { ScreenChromeContext } from "@mrmeg/expo-ui/state";
import { NAV_DESTINATIONS } from "../navDestinations";
import { tabScreenEdges, tabTitleFor, useTabHeaderTitle, useTabScrollProps } from "../tabTitle";

const [first] = NAV_DESTINATIONS;
const last = NAV_DESTINATIONS[NAV_DESTINATIONS.length - 1];

describe("tabTitleFor", () => {
  it("maps each tab to its destination label", () => {
    for (const { name, label } of NAV_DESTINATIONS) expect(tabTitleFor(name)).toBe(label);
  });

  it("defaults to the first tab for an unknown or missing tab", () => {
    expect(tabTitleFor("nope")).toBe(first.label);
    expect(tabTitleFor(undefined)).toBe(first.label);
  });
});

describe("useTabHeaderTitle", () => {
  beforeEach(() => mockSetOptions.mockClear());

  it("sets the parent stack header title to the focused tab's label", async () => {
    await renderHook(() => useTabHeaderTitle(last.name));
    expect(mockSetOptions).toHaveBeenCalledWith({ title: last.label });
  });

  it("follows the tab it is called for and reveals the header on tab focus", async () => {
    const revealHeader = jest.fn();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        ScreenChromeContext.Provider,
        { value: { headerInset: 100, revealHeader } },
        children,
      );
    await renderHook(() => useTabHeaderTitle(first.name), { wrapper });
    expect(mockSetOptions).toHaveBeenLastCalledWith({ title: first.label });
    expect(revealHeader).toHaveBeenCalledTimes(1);
  });

  it("returns automatic content inset adjustment on iOS", async () => {
    const { result } = await renderHook(() => useTabScrollProps(first.name));
    expect(result.current).toEqual({ contentInsetAdjustmentBehavior: "automatic" });
  });

  it("leaves a screen that is not a tab to its own stack header and bottom inset", async () => {
    await renderHook(() => useTabHeaderTitle("not-a-tab"));
    await renderHook(() => useTabHeaderTitle(null));
    expect(mockSetOptions).not.toHaveBeenCalled();
    const { result } = await renderHook(() => useTabScrollProps("not-a-tab"));
    expect(result.current).toEqual({});
    expect(tabScreenEdges("not-a-tab")).toEqual(["bottom"]);
    expect(tabScreenEdges(first.name)).toEqual([]);
  });
});
