/**
 * Sign-in over a page: which shape it takes, that the shape holds for one opening,
 * and that it closes itself once the person is in.
 */
import "@/test/mockTheme";

import { Dimensions, Platform } from "react-native";
import { act, render, screen } from "@testing-library/react-native";

jest.mock("../../hooks/useAuth", () => ({ useAuth: () => ({}) }));
jest.mock("@mrmeg/expo-ui/components/BottomSheet", () => {
  const { View } = require("react-native");
  const Part = ({ children }: any) => <View>{children}</View>;
  const BottomSheet = ({ open, children }: any) => (open ? <View testID="sheet">{children}</View> : null);
  return { BottomSheet: Object.assign(BottomSheet, { Content: Part, Header: Part, Body: Part }) };
});
jest.mock("@mrmeg/expo-ui/components/Dialog", () => {
  const { Text, View } = require("react-native");
  const Part = ({ children }: any) => <View>{children}</View>;
  const Dialog = ({ open, children }: any) => (open ? <View testID="dialog">{children}</View> : null);
  return { Dialog: Object.assign(Dialog, { Content: Part, Title: ({ children }: any) => <Text>{children}</Text> }) };
});

import { closeSignIn, openSignIn, useSignInPrompt } from "../../signInPrompt";
import { useAuthStore } from "../../stores/authStore";
import { SignInPrompt } from "../SignInPrompt";

const windowIs = (width: number) =>
  jest.spyOn(Dimensions, "get").mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 });

describe("SignInPrompt", () => {
  beforeEach(() => {
    useAuthStore.setState({ state: "unauthenticated", user: null, error: null } as never);
    openSignIn("Sign in to see your tasks");
  });
  afterEach(() => {
    closeSignIn();
    jest.restoreAllMocks();
  });

  it.each([
    ["web", 1280, "dialog"],
    ["web", 768, "dialog"],
    ["web", 767, "sheet"],
    ["ios", 1024, "sheet"],
    ["android", 412, "sheet"],
  ] as const)("on %s at %d wide is a %s", async (os, width, shape) => {
    jest.replaceProperty(Platform, "OS", os);
    windowIs(width);
    await render(<SignInPrompt />);

    expect(screen.getByTestId(shape)).toBeTruthy();
    expect(screen.queryByTestId(shape === "dialog" ? "sheet" : "dialog")).toBeNull();
    // The asking screen's words, and none of the page's own furniture.
    expect(screen.getByText("Sign in to see your tasks")).toBeTruthy();
    expect(screen.queryByTestId("auth-panel")).toBeNull();
  });

  it("keeps its shape when the window crosses the line, so no step starts over", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const size = windowIs(1280);
    const view = await render(<SignInPrompt />);
    size.mockReturnValue({ width: 400, height: 900, scale: 1, fontScale: 1 });
    await view.rerender(<SignInPrompt />);

    expect(screen.getByTestId("dialog")).toBeTruthy();
  });

  it("closes once the person is signed in, however that happened", async () => {
    windowIs(390);
    await render(<SignInPrompt />);
    await act(async () => useAuthStore.setState({ state: "authenticated" } as never));

    expect(useSignInPrompt.getState().open).toBe(false);
    expect(screen.queryByTestId("sheet")).toBeNull();
  });

  it("does not open over someone whose session loaded after the tap", async () => {
    windowIs(390);
    useAuthStore.setState({ state: "authenticated" } as never);
    await render(<SignInPrompt />);

    expect(useSignInPrompt.getState().open).toBe(false);
    expect(screen.queryByTestId("sheet")).toBeNull();
  });
});
