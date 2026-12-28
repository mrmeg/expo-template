import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { Screen } from "../Screen";
import { spacing } from "../../constants/spacing";
import { ScreenBackdropContext } from "../../state/screenBackdrop";
import { ScreenChromeContext } from "../../state/screenChrome";
import { WebDocumentScrollContext } from "../../state/webDocumentScroll";

const ISLAND = { top: 59, bottom: 34, left: 0, right: 0 };

const withInsets = (node: React.ReactElement, insets = ISLAND) => (
  <SafeAreaInsetsContext.Provider value={insets}>{node}</SafeAreaInsetsContext.Provider>
);
const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;

describe("Screen", () => {
  it("pads the edges it owns with the window insets, plus the one horizontal screen inset", async () => {
    await render(withInsets(<Screen edges={["top", "bottom"]} testID="s"><Text>hi</Text></Screen>));
    expect(style("s")).toMatchObject({ paddingTop: 59, paddingBottom: 34, paddingLeft: spacing.screenPadding, paddingRight: spacing.screenPadding, flex: 1 });
  });

  it("never pads an edge it does not own (a Stack header already insets the top)", async () => {
    await render(withInsets(<Screen edges={["bottom"]} testID="s"><Text>hi</Text></Screen>));
    const s = style("s");
    expect(s.paddingTop).toBeUndefined();
    expect(s.paddingBottom).toBe(34);
  });

  it("adds the caller's padding to the inset instead of replacing it", async () => {
    await render(withInsets(<Screen edges={["bottom"]} contentContainerStyle={{ paddingBottom: spacing.xxl, paddingTop: spacing.md }} testID="s"><Text>hi</Text></Screen>));
    expect(style("s")).toMatchObject({ paddingBottom: spacing.xxl + 34, paddingTop: spacing.md });
  });

  it("puts the padding on the ScrollView's content container when scrolling", async () => {
    await render(withInsets(<Screen edges={["top", "bottom"]} scroll testID="s"><Text>hi</Text></Screen>));
    const outer = style("s");
    expect(outer.paddingTop).toBeUndefined();
    const content = StyleSheet.flatten(screen.getByTestId("s").props.contentContainerStyle) as Record<string, unknown>;
    expect(content).toMatchObject({ paddingTop: 59, paddingBottom: 34, paddingLeft: spacing.screenPadding });
  });

  it("drops the horizontal inset for full-bleed rows and adds side insets only when named", async () => {
    await render(withInsets(<Screen edges={["left", "right"]} padded={false} testID="s"><Text>hi</Text></Screen>, { top: 0, bottom: 0, left: 44, right: 44 }));
    expect(style("s")).toMatchObject({ paddingLeft: 44, paddingRight: 44 });
    expect(style("s").paddingTop).toBeUndefined();
  });

  it("renders the scroll component it is given, with the same props a ScrollView gets", async () => {
    const Custom = jest.fn((props: Record<string, unknown>) => <Text testID={props.testID as string}>custom</Text>);
    await render(withInsets(
      <Screen edges={["bottom"]} scroll scrollComponent={Custom} scrollProps={{ keyboardShouldPersistTaps: "handled" }} contentContainerStyle={{ paddingBottom: spacing.md }} testID="s">
        <Text>hi</Text>
      </Screen>,
    ));
    const props = Custom.mock.calls[0][0];
    expect(props.keyboardShouldPersistTaps).toBe("handled");
    expect(StyleSheet.flatten(props.contentContainerStyle as never)).toMatchObject({ paddingBottom: spacing.md + 34 });
    expect(screen.getByTestId("s")).toBeTruthy();
  });

  it("stays a ScrollView on native even when web document scrolling is on", async () => {
    await render(withInsets(
      <WebDocumentScrollContext.Provider value>
        <Screen edges={["bottom"]} scroll testID="s"><Text>hi</Text></Screen>
      </WebDocumentScrollContext.Provider>,
    ));
    const root = screen.getByTestId("s");
    expect(root.props.dataSet).toBeUndefined();
    expect(StyleSheet.flatten(root.props.contentContainerStyle)).toMatchObject({ paddingBottom: 34 });
  });

  it("paints the theme background under the insets", async () => {
    await render(<Screen edges={[]} testID="s"><Text>hi</Text></Screen>);
    expect(style("s").backgroundColor).toBeTruthy();
  });

  it("renders the inherited screenBackdrop and lets a screen opt out with backdrop={null}", async () => {
    await render(
      <ScreenBackdropContext.Provider value={<Text testID="bg">glow</Text>}>
        <Screen edges={[]} testID="s"><Text>hi</Text></Screen>
      </ScreenBackdropContext.Provider>,
    );
    expect(screen.getByTestId("bg")).toBeTruthy();

    await render(
      <ScreenBackdropContext.Provider value={<Text testID="bg-off">glow</Text>}>
        <Screen edges={[]} backdrop={null} testID="s2"><Text>hi</Text></Screen>
      </ScreenBackdropContext.Provider>,
    );
    expect(screen.queryByTestId("bg-off")).toBeNull();
  });

  it("clears an overlaying transparent header from ScreenChromeContext unless top is owned or headerInset is none", async () => {
    await render(withInsets(
      <ScreenChromeContext.Provider value={{ headerInset: 103 }}>
        <Screen edges={["bottom"]} testID="s"><Text>hi</Text></Screen>
      </ScreenChromeContext.Provider>,
    ));
    expect(style("s")).toMatchObject({ paddingTop: 103, paddingBottom: 34 });

    await render(withInsets(
      <ScreenChromeContext.Provider value={{ headerInset: 103 }}>
        <Screen edges={["bottom"]} headerInset="none" testID="s-none"><Text>hi</Text></Screen>
      </ScreenChromeContext.Provider>,
    ));
    expect(style("s-none").paddingTop).toBeUndefined();

    await render(withInsets(
      <ScreenChromeContext.Provider value={{ headerInset: 103 }}>
        <Screen edges={["top", "bottom"]} testID="s-top"><Text>hi</Text></Screen>
      </ScreenChromeContext.Provider>,
    ));
    expect(style("s-top").paddingTop).toBe(59);
  });

  it("subtracts insets.top on iOS ScrollView with automatic inset adjustment and forwards scroll metrics", async () => {
    const chromeScroll = jest.fn();
    const callerScroll = jest.fn();
    await render(withInsets(
      <ScreenChromeContext.Provider value={{ headerInset: 103, onScroll: chromeScroll }}>
        <Screen
          edges={[]}
          scroll
          scrollProps={{ contentInsetAdjustmentBehavior: "automatic", onScroll: callerScroll }}
          testID="s-auto"
        >
          <Text>hi</Text>
        </Screen>
      </ScreenChromeContext.Provider>,
    ));
    const root = screen.getByTestId("s-auto");
    const content = StyleSheet.flatten(root.props.contentContainerStyle) as Record<string, unknown>;
    expect(content.paddingTop).toBe(44);
    expect(root.props.scrollEventThrottle).toBe(16);

    const scrollEvent = {
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 390, height: 1500 },
        layoutMeasurement: { width: 390, height: 800 },
      },
    };
    root.props.onScroll(scrollEvent);
    expect(callerScroll).toHaveBeenCalledWith(scrollEvent);
    expect(chromeScroll).toHaveBeenCalledWith({ y: 120, maxY: 700 });
  });

  it("lets a button take the first tap while the keyboard is up, unless told otherwise", async () => {
    await render(
      <>
        <Screen edges={[]} scroll testID="s-taps" />
        <Screen edges={[]} scroll scrollProps={{ keyboardShouldPersistTaps: "always" }} testID="s-always" />
      </>,
    );
    expect(screen.getByTestId("s-taps").props.keyboardShouldPersistTaps).toBe("handled");
    expect(screen.getByTestId("s-always").props.keyboardShouldPersistTaps).toBe("always");
  });
});
