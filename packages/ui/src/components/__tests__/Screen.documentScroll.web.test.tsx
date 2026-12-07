/**
 * Screen on web under `UIProvider webDocumentScroll`: `scroll` renders a page
 * the browser scrolls (two Views, the page marker, no scroll view); without
 * the opt-in it is still a ScrollView. The provider adds the stylesheet.
 */
import "./forceWebPlatform";
import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { Screen } from "../Screen";
import { UIProvider } from "../UIProvider";
import { WEB_DOCUMENT_SCROLL_PAGE_ATTRIBUTE } from "../../lib/webDocumentScroll";
import { WebDocumentScrollContext, useWebDocumentScroll } from "../../state/webDocumentScroll";

jest.mock("@rn-primitives/portal", () => ({ PortalHost: () => null }));
jest.mock("../Notification", () => ({ Notification: () => null }));
jest.mock("../StatusBar", () => ({ StatusBar: () => null }));
// The test renderer is React Native's, which takes text only inside <Text>;
// an empty stylesheet renders the <style> element without a text child.
jest.mock("../../lib/webDocumentScroll", () => ({
  ...jest.requireActual("../../lib/webDocumentScroll"),
  getWebDocumentScrollCss: () => "",
}));
const { getWebDocumentScrollCss } = jest.requireActual("../../lib/webDocumentScroll") as typeof import("../../lib/webDocumentScroll");

const page = (scroll: boolean) => (
  <Screen
    edges={[]}
    scroll={scroll}
    testID="s"
    style={{ flex: 1 }}
    contentContainerStyle={{ paddingBottom: 24 }}
    scrollProps={{ keyboardShouldPersistTaps: "handled" }}
  >
    <Text>hi</Text>
  </Screen>
);

describe("Screen with web document scrolling", () => {
  it("renders a page the document scrolls: marked, no scroll view, content padded", async () => {
    await render(<WebDocumentScrollContext.Provider value>{page(true)}</WebDocumentScrollContext.Provider>);
    const root = screen.getByTestId("s");
    expect(root.props.dataSet).toEqual({ documentScrollPage: "true" });
    // Nothing a ScrollView takes reaches it.
    expect(root.props.contentContainerStyle).toBeUndefined();
    expect(root.props.keyboardShouldPersistTaps).toBeUndefined();
    expect(StyleSheet.flatten(root.props.style)).toMatchObject({ flex: 1 });
    // The content box carries contentContainerStyle plus the screen inset.
    const content = screen.getByText("hi").parent;
    expect(StyleSheet.flatten(content?.props.style)).toMatchObject({ paddingBottom: 24, paddingLeft: 16, paddingRight: 16 });
  });

  it("keeps a ScrollView without the opt-in", async () => {
    await render(page(true));
    const root = screen.getByTestId("s");
    expect(root.props.dataSet).toBeUndefined();
    expect(StyleSheet.flatten(root.props.contentContainerStyle)).toMatchObject({ paddingBottom: 24 });
    expect(root.props.keyboardShouldPersistTaps).toBe("handled");
  });

  it("leaves the non-scrolling variant alone", async () => {
    await render(<WebDocumentScrollContext.Provider value>{page(false)}</WebDocumentScrollContext.Provider>);
    expect(screen.getByTestId("s").props.dataSet).toBeUndefined();
  });

  it("is switched on by UIProvider, which adds the stylesheet once", async () => {
    let seen: boolean | undefined;
    function Probe() {
      seen = useWebDocumentScroll();
      return null;
    }
    const { toJSON } = await render(
      <UIProvider webDocumentScroll>
        <Probe />
        {page(true)}
      </UIProvider>,
    );
    expect(seen).toBe(true);
    expect(screen.getByTestId("s").props.dataSet).toEqual({ documentScrollPage: "true" });
    const tree = JSON.stringify(toJSON());
    expect(tree.match(/"type":"style"/g) ?? []).toHaveLength(1);
    expect(tree).toContain('"href":"mrmeg-expo-ui-document-scroll"');
  });

  it("is off by default under UIProvider", async () => {
    let seen: boolean | undefined;
    function Probe() {
      seen = useWebDocumentScroll();
      return null;
    }
    const { toJSON } = await render(
      <UIProvider>
        <Probe />
      </UIProvider>,
    );
    expect(seen).toBe(false);
    expect(JSON.stringify(toJSON() ?? null)).not.toContain("mrmeg-expo-ui-document-scroll");
  });

  it("places UIProvider screenBackdrop inside the outer full-bleed frame, outside maxWidth content", async () => {
    await render(
      <UIProvider webDocumentScroll screenBackdrop={<Text testID="backdrop">glow</Text>}>
        <Screen
          edges={[]}
          scroll
          testID="s"
          contentContainerStyle={{ maxWidth: 640, alignSelf: "center" }}
        >
          <Text>body</Text>
        </Screen>
      </UIProvider>,
    );
    const root = screen.getByTestId("s");
    const backdrop = screen.getByTestId("backdrop");
    const content = screen.getByText("body").parent;
    expect(backdrop.parent).toBe(root);
    expect(backdrop.parent).not.toBe(content);
  });
});

describe("the document-scroll stylesheet", () => {
  const css = getWebDocumentScrollCss();

  it("lets the page grow past the window and the document scroll", () => {
    expect(css).toContain(":root{height:auto}");
    expect(css).toContain(":root body{height:auto;overflow:visible}");
    expect(css).toContain("min-height:100dvh");
  });

  it("keys the normal-flow rule on the page attribute, not generated class names", () => {
    expect(css).toContain(`#root div:has([${WEB_DOCUMENT_SCROLL_PAGE_ATTRIBUTE}]){position:relative}`);
    expect(css).not.toMatch(/\.css-|\.r-/);
  });
});
