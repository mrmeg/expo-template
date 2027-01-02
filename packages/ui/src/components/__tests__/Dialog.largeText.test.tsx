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
    ["a view that shrinks", <View key="list" style={{ flexShrink: 1 }}><Text>Own</Text></View>],
  ])("leaves one alone that brings %s: two scrollers would hide its buttons", async (_name, list) => {
    await render(<Dialog open><Dialog.Content testID="card"><Dialog.Title>Title</Dialog.Title>{list}</Dialog.Content></Dialog>);
    expect(text("Own")).toBeTruthy();
    expect(screen.queryByTestId(CARD)).toBeNull();
    expect(screen.queryByTestId(MIDDLE)).toBeNull();
    // What lets that list be shorter than all its rows.
    expect(styleOf(screen.getByTestId("card")).flexShrink).toBe(1);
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
