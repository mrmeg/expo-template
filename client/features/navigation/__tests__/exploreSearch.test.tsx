/**
 * The sidebar's "Search…" lands in Explore's own field. Nothing else fails if
 * the request and the field come apart: the press would just open the page.
 */
import React from "react";
import { TextInput } from "react-native";
import { act, render, screen } from "@testing-library/react-native";

const mockScreen = { focused: true };

// `useFocusEffect` runs its effect while the screen is on top, and again when the callback changes.
jest.mock("expo-router", () => {
  const React_ = require("react");
  return {
    useFocusEffect: (effect: () => void) => {
      const { focused } = mockScreen;
      React_.useEffect(() => (focused ? effect() : undefined), [effect, focused]);
    },
    useNavigation: () => ({ getParent: () => ({ setOptions: jest.fn() }) }),
    useRouter: () => ({ push: jest.fn() }),
    useIsFocused: () => mockScreen.focused,
    Link: ({ children }: { children: React.ReactNode }) => children,
    Stack: { Screen: () => null },
  };
});

jest.mock("@/client/showcase/lazyGallery", () => ({ LazyExplorePreview: () => null, LazyExploreSpotlight: () => null }));

import ExploreScreen from "@/client/showcase/ExploreScreen";
import { requestExploreSearch } from "../exploreSearch";

afterEach(() => {
  mockScreen.focused = true;
});

describe("requestExploreSearch", () => {
  it("focuses the search field of an open Explore, once per request", async () => {
    const focus = jest.spyOn(TextInput.prototype as { focus: () => void }, "focus").mockImplementation(() => {});
    await render(<ExploreScreen />);
    expect(focus).not.toHaveBeenCalled();

    await act(async () => requestExploreSearch());
    expect(focus).toHaveBeenCalledTimes(1);
    await act(async () => requestExploreSearch());
    expect(focus).toHaveBeenCalledTimes(2);
  });

  it("waits for Explore to be the screen on top", async () => {
    const focus = jest.spyOn(TextInput.prototype as { focus: () => void }, "focus").mockImplementation(() => {});
    mockScreen.focused = false;
    const view = await render(<ExploreScreen />);
    await act(async () => requestExploreSearch());
    expect(focus).not.toHaveBeenCalled();

    mockScreen.focused = true;
    await view.rerender(<ExploreScreen />);
    expect(screen.getByTestId("explore-search")).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
