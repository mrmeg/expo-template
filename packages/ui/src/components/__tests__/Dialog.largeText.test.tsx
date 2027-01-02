/**
 * Dialogs taller or wider than the screen: what stays, what scrolls, and the
 * order of the buttons. Jest lays nothing out, so each test reports the heights
 * and widths a phone would.
 */
import "@/test/mockTheme";

import React from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AlertDialog, Dialog } from "../Dialog";
import { Button } from "../Button";
import { Drawer } from "../Drawer";
import { PortalHost } from "@rn-primitives/portal";

jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
let mockRow: { needed: number; available: number } | undefined;
jest.mock("../../internal/dialog/fit", () => ({
  ...jest.requireActual("../../internal/dialog/fit"),
  rowWidths: () => mockRow,
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockRow = undefined;
});
afterEach(() => jest.useRealTimers());

const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as object) as Record<string, unknown>;
const CARD = "dialog-card-scroll";
const MIDDLE = "dialog-scroll";
const text = (name: string) => screen.getByText(name);
const isInside = (name: string, testID: string) => {
  for (let node = text(name).parent; node; node = node.parent) if (node.props.testID === testID) return true;
  return false;
};

/** What a phone reports: the column's height, the middle's, and all there is in the middle. */
async function layOut({ column, region, content }: { column: number; region: number; content: number }) {
  await fireEvent(screen.getByTestId(MIDDLE), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: region } } });
  await fireEvent(screen.getByTestId(MIDDLE), "contentSizeChange", 300, content);
  await fireEvent(screen.getByTestId(CARD), "contentSizeChange", 300, column);
  await act(() => jest.advanceTimersByTime(50));
}
/** The card's own scroller, and the middle's. */
const scrolls = () => [screen.getByTestId(CARD).props.scrollEnabled, screen.getByTestId(MIDDLE).props.scrollEnabled];

function Form() {
  const [name, setName] = React.useState("");
  return (
    <Pressable testID="field" onPress={() => setName("typed")}>
      <Text>{`Name ${name}`}</Text>
    </Pressable>
  );
}

function Counter() {
  const [count, setCount] = React.useState(0);
  return <Text onPress={() => setCount(count + 1)}>{`Pressed ${count}`}</Text>;
}

const form = (
  <Dialog open>
    <Dialog.Content testID="card">
      <Dialog.Header>
        <Dialog.Title>Title</Dialog.Title>
        <Dialog.Description>Description</Dialog.Description>
      </Dialog.Header>
      <Form />
      <Dialog.Footer>
        <Dialog.Close asChild><Button preset="ghost" text="Cancel" /></Dialog.Close>
        <Button text="Save" />
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog>
);

describe("a dialog taller than the screen", () => {
  it("scrolls between its title and its buttons", async () => {
    await render(form);
    expect(isInside("Name ", MIDDLE)).toBe(true);
    for (const stays of ["Title", "Description", "Cancel", "Save"]) expect(isInside(stays, MIDDLE)).toBe(false);
    await layOut({ column: 600, region: 400, content: 900 });
    expect(scrolls()).toEqual([false, true]);
  });

  it("scrolls as a whole when the title and the buttons leave it no room, and back, keeping the field", async () => {
    await render(form);
    await fireEvent.press(screen.getByTestId("field"));
    await layOut({ column: 1100, region: 20, content: 300 });
    expect(scrolls()).toEqual([true, false]);
    expect(text("Name typed")).toBeTruthy();
    await layOut({ column: 500, region: 300, content: 300 });
    expect(scrolls()).toEqual([false, true]);
    expect(text("Name typed")).toBeTruthy();
  });

  it("is never taller than its share of the window, less the keyboard", async () => {
    await render(form);
    expect(styleOf(screen.getByTestId("card")).flexShrink).toBe(1);
    const maxHeight = () => StyleSheet.flatten(screen.getByTestId(CARD).props.contentContainerStyle).maxHeight;
    const before = maxHeight();
    await fireEvent(screen.getByTestId("dialog-safe-area"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 400 } } });
    expect(maxHeight()).toBe(400 * 0.85 - 2);
    expect(before).toBeGreaterThan(400);
  });

  it("an alert keeps its title and its buttons, and scrolls its text", async () => {
    await render(
      <AlertDialog open>
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Title>Title</AlertDialog.Title>
            <AlertDialog.Description>Description</AlertDialog.Description>
          </AlertDialog.Header>
          <AlertDialog.Footer><AlertDialog.Action><Text>Delete</Text></AlertDialog.Action></AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog>,
    );
    expect(isInside("Description", MIDDLE)).toBe(true);
    expect(isInside("Title", MIDDLE)).toBe(false);
    expect(isInside("Delete", MIDDLE)).toBe(false);
  });

  it.each([
    ["a ScrollView", <ScrollView key="list"><Text>Own</Text></ScrollView>],
    ["a list", <FlatList key="list" data={["Own"]} renderItem={({ item }) => <Text>{item}</Text>} />],
    ["a ScrollView in a view", <View key="list" style={{ flexShrink: 1 }}><ScrollView><Text>Own</Text></ScrollView></View>],
  ])("leaves one alone that brings %s: two scrollers would hide its buttons", async (_name, list) => {
    await render(<Dialog open><Dialog.Content testID="card"><Dialog.Title>Title</Dialog.Title>{list}</Dialog.Content></Dialog>);
    expect(text("Own")).toBeTruthy();
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(screen.queryByTestId(MIDDLE)).toBeNull();
    // What lets that list be shorter than all its rows.
    expect(styleOf(screen.getByTestId("card")).flexShrink).toBe(1);
  });

  it.each([
    ["a row of chips that scrolls sideways", <ScrollView key="x" horizontal><Text>Own</Text></ScrollView>],
    ["a view that shrinks", <View key="x" style={{ flexShrink: 1 }}><Text>Own</Text></View>],
    ["a view that fills", <View key="x" style={{ flex: 1 }}><Text>Own</Text></View>],
  ])("still scrolls one with %s", async (_name, child) => {
    await render(<Dialog open><Dialog.Content><Dialog.Title>Title</Dialog.Title>{child}<Text>Body</Text></Dialog.Content></Dialog>);
    expect(isInside("Body", MIDDLE)).toBe(true);
  });

  it("does as `scrollable` says, whatever it sees", async () => {
    const view = (scrollable: boolean, body: React.ReactNode) => (
      <Dialog open><Dialog.Content scrollable={scrollable}><Dialog.Title>Title</Dialog.Title>{body}</Dialog.Content></Dialog>
    );
    await render(view(false, <Text>Body</Text>));
    expect(screen.queryByTestId(CARD)).toBeNull();
    await screen.unmount();
    await render(view(true, <ScrollView style={{ maxHeight: 90 }}><Text>Body</Text></ScrollView>));
    expect(isInside("Body", MIDDLE)).toBe(true);
  });

  it("keeps a field when a list comes up beside it, and the buttons when an error comes after them", async () => {
    const view = (more: boolean) => (
      <Dialog open>
        <Dialog.Content>
          <Dialog.Title>Title</Dialog.Title>
          <Form />
          {more ? <ScrollView><Text>Result</Text></ScrollView> : <Text>Nothing yet</Text>}
          <Dialog.Footer><Counter /></Dialog.Footer>
          {more && <Text>Error</Text>}
        </Dialog.Content>
      </Dialog>
    );
    await render(view(false));
    await fireEvent.press(screen.getByTestId("field"));
    await fireEvent.press(text("Pressed 0"));
    await screen.rerender(view(true));
    expect(text("Result")).toBeTruthy();
    expect(text("Name typed")).toBeTruthy();
    expect(text("Pressed 1")).toBeTruthy();
    expect(isInside("Error", MIDDLE)).toBe(false);
  });

  it("looks at its children again each time it opens", async () => {
    const view = (open: boolean) => (
      <Dialog open={open} onOpenChange={() => {}}>
        <Dialog.Content><Dialog.Title>Title</Dialog.Title>{open && <ScrollView><Text>Own</Text></ScrollView>}</Dialog.Content>
      </Dialog>
    );
    await render(view(false));
    await screen.rerender(view(true));
    expect(screen.queryByTestId(CARD)).toBeNull();
  });

  it("an alert may have a dialog with a header of its own in its header", async () => {
    await render(
      <AlertDialog open>
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Title>Outer</AlertDialog.Title>
            <Dialog open>
              <Dialog.Content><Dialog.Header><Dialog.Title>Inner</Dialog.Title><Dialog.Description>More</Dialog.Description></Dialog.Header></Dialog.Content>
            </Dialog>
          </AlertDialog.Header>
        </AlertDialog.Content>
      </AlertDialog>,
    );
    expect(screen.getAllByText("Outer")).toHaveLength(1);
    expect(screen.getAllByText("Inner")).toHaveLength(1);
  });

  it("does not split a header that is a row", async () => {
    await render(
      <Dialog open>
        <Dialog.Content>
          <Dialog.Header testID="header" style={{ flexDirection: "row", alignItems: "center" }}>
            <Dialog.Title>Title</Dialog.Title><Text>X</Text>
          </Dialog.Header>
        </Dialog.Content>
      </Dialog>,
    );
    expect(text("X").parent!.props.testID).toBe("header");
  });

  it("cuts nothing off at the card's edge while it fits", async () => {
    await render(form);
    const overflow = () => [CARD, MIDDLE].map((id) => styleOf(screen.getByTestId(id)).overflow);
    await layOut({ column: 400, region: 200, content: 200 });
    expect(overflow()).toEqual(["visible", "visible"]);
    await layOut({ column: 500, region: 200, content: 900 });
    expect(overflow()).not.toContain("visible");
  });

  it("spreads its children over a card with a height of its own, which scrolls as a whole", async () => {
    await render(
      <Dialog open>
        <Dialog.Content testID="card" style={{ minHeight: 400, justifyContent: "space-between" }}>
          <Dialog.Title>Title</Dialog.Title><Text>Body</Text><Dialog.Footer><Text>Save</Text></Dialog.Footer>
        </Dialog.Content>
      </Dialog>,
    );
    expect(screen.queryByTestId(MIDDLE)).toBeNull();
    const card = screen.getByTestId(CARD).props;
    expect(card.scrollEnabled).toBe(true);
    expect(StyleSheet.flatten(card.style).flexGrow).toBe(1);
    expect(StyleSheet.flatten(card.contentContainerStyle)).toMatchObject({ flexGrow: 1, justifyContent: "space-between" });
    expect(styleOf(screen.getByTestId("card")).minHeight).toBe(400);
    await fireEvent(screen.getByTestId("dialog-safe-area"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 300 } } });
    expect(styleOf(screen.getByTestId("card")).minHeight).toBe(300 * 0.85);
  });

  it.each([
    ["column", undefined],
    ["row", { flexDirection: "row" as const }],
  ])("keeps a field in a header that is a %s when an error comes up under it", async (_name, style) => {
    const view = (error: boolean) => (
      <Dialog open>
        <Dialog.Content>
          <Dialog.Header style={style}><Dialog.Title>Title</Dialog.Title><Form /></Dialog.Header>
          {error && <Text>Error</Text>}
          <Dialog.Footer><Counter /></Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    );
    await render(view(false));
    await fireEvent.press(screen.getByTestId("field"));
    await screen.rerender(view(true));
    expect(text("Name typed")).toBeTruthy();
    expect(isInside("Error", MIDDLE)).toBe(true);
    // One part scrolls, not two.
    expect(screen.getAllByTestId(MIDDLE).filter((node) => node.props.scrollEnabled)).toHaveLength(1);
    await screen.rerender(view(false));
    expect(text("Name typed")).toBeTruthy();
  });

  it("knows the header's heights again when an error under it goes", async () => {
    const view = (error: boolean) => (
      <Dialog open>
        <Dialog.Content>
          <Dialog.Header><Dialog.Title>Title</Dialog.Title><Text>Long</Text></Dialog.Header>
          {error && <Text>Error</Text>}
          <Dialog.Footer><Text>Save</Text></Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    );
    await render(view(false));
    await layOut({ column: 500, region: 200, content: 900 });
    expect(scrolls()).toEqual([false, true]);
    await screen.rerender(view(true));
    const body = screen.getAllByTestId(MIDDLE)[1];
    await fireEvent(body, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 20 } } });
    await fireEvent(body, "contentSizeChange", 300, 20);
    await act(() => jest.advanceTimersByTime(50));
    await screen.rerender(view(false));
    expect(scrolls()).toEqual([false, true]);
    expect(styleOf(screen.getByTestId(MIDDLE)).overflow).toBeUndefined();
  });

  it("keeps a title whose body comes later, and takes `minHeight: 0` for no height", async () => {
    const view = (body: boolean) => (
      <Dialog open>
        <Dialog.Content style={{ minHeight: 0 }}><Dialog.Header><Dialog.Title>Title</Dialog.Title></Dialog.Header>{body && <Text>Body</Text>}</Dialog.Content>
      </Dialog>
    );
    await render(view(false));
    await screen.rerender(view(true));
    expect(isInside("Title", MIDDLE)).toBe(false);
    expect(isInside("Body", MIDDLE)).toBe(true);
  });

  it("a placed button written first is still met first, over the scroller", async () => {
    await render(
      <Dialog open>
        <Dialog.Content>
          <Dialog.Close testID="x" style={{ position: "absolute", top: 8, right: 8 }}><Text>Close</Text></Dialog.Close>
          <Dialog.Title>Title</Dialog.Title>
          <Text style={{ position: "absolute", width: 1 }}>Unseen</Text>
        </Dialog.Content>
      </Dialog>,
    );
    expect(screen.getAllByText(/./).map((node) => node.props.children)).toEqual(["Close", "Title", "Unseen"]);
    expect(styleOf(screen.getByTestId("x")).zIndex).toBe(1);
  });

  it("does not scroll a button the app placed in the card's corner", async () => {
    await render(
      <Dialog open>
        <Dialog.Content>
          <Dialog.Title>Title</Dialog.Title>
          <Dialog.Close style={{ position: "absolute", top: 8, right: 8 }}><Text>Close</Text></Dialog.Close>
          <Text>Body</Text>
        </Dialog.Content>
      </Dialog>,
    );
    expect(isInside("Body", MIDDLE)).toBe(true);
    expect(isInside("Close", CARD)).toBe(false);
  });
});

describe("a dialog's buttons", () => {
  const Words = ({ children, Kind = AlertDialog }: any) => (
    <Kind open>
      <Kind.Content><Kind.Title>Title</Kind.Title><Kind.Footer testID="footer">{children}</Kind.Footer></Kind.Content>
    </Kind>
  );
  const order = () => screen.getAllByText(/^(Cancel|Save|Skip)$/).map((node) => node.props.children);
  const pair = [
    <Dialog.Close key="c" asChild><Button text="Cancel" /></Dialog.Close>,
    <Button key="k" text="Skip" />,
    <Button key="s" text="Save" />,
  ];

  it("stay a row that fits", async () => {
    mockRow = { needed: 250, available: 300 };
    await render(<Words Kind={Dialog}>{pair}</Words>);
    expect(order()).toEqual(["Cancel", "Skip", "Save"]);
    expect(styleOf(screen.getByTestId("footer")).flexDirection).toBe("row");
  });

  it("go under each other at full width when the row does not fit, the last one first", async () => {
    mockRow = { needed: 350, available: 300 };
    await render(<Words Kind={Dialog}>{pair}</Words>);
    expect(order()).toEqual(["Save", "Skip", "Cancel"]);
    expect(styleOf(screen.getByTestId("footer"))).toMatchObject({ flexDirection: "column", alignItems: "stretch" });
    for (const button of screen.getAllByRole("button")) expect(styleOf(button).alignSelf).toBe("stretch");
  });

  it("put an alert's action first and its cancel last, whatever order they were written in", async () => {
    mockRow = { needed: 350, available: 300 };
    await render(
      <Words>
        <AlertDialog.Action><Text>Save</Text></AlertDialog.Action>
        <AlertDialog.Cancel><Text>Cancel</Text></AlertDialog.Cancel>
      </Words>,
    );
    expect(order()).toEqual(["Save", "Cancel"]);
  });

  it("stay as they are in a footer the app lays out itself", async () => {
    mockRow = { needed: 350, available: 300 };
    await render(
      <Dialog open>
        <Dialog.Content><Dialog.Footer style={{ flexDirection: "column" }}>{pair}</Dialog.Footer></Dialog.Content>
      </Dialog>,
    );
    expect(order()).toEqual(["Cancel", "Skip", "Save"]);
  });
});

it("a drawer's title may take two lines", async () => {
  await render(
    <>
      <Drawer open><Drawer.Content><Drawer.Header title="Projects and archive" /></Drawer.Content></Drawer>
      <PortalHost />
    </>,
  );
  expect(text("Projects and archive").props.numberOfLines).toBe(2);
});
