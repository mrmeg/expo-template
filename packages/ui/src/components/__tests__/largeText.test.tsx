/**
 * Controls at the largest text size: tab labels stay whole, joined toggles stay
 * on screen, and a toast's action does not squeeze its words.
 */
import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { Button } from "../Button";
import { ButtonRow } from "../ButtonRow";
import { Checkbox } from "../Checkbox";
import { Dialog } from "../Dialog";
import { Drawer } from "../Drawer";
import { EmptyState } from "../EmptyState";
import { IconButton } from "../IconButton";
import { Notification } from "../Notification";
import { RadioGroup } from "../RadioGroup";
import { Tabs } from "../Tabs";
import { ToggleGroup, ToggleGroupItem } from "../ToggleGroup";
import { PortalHost } from "@rn-primitives/portal";
import { globalUIStore } from "../../state/globalUIStore";

let mockFontScale = 1;
let mockWidth = 375;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 667, scale: 2, fontScale: mockFontScale }),
}));
let mockRow: { needed: number; available: number } | undefined;
jest.mock("../../internal/dialog/fit", () => ({
  ...jest.requireActual("../../internal/dialog/fit"),
  rowWidths: () => mockRow,
}));
afterEach(() => {
  mockFontScale = 1;
  mockWidth = 375;
  mockRow = undefined;
});
const styleOf = (node: any) => StyleSheet.flatten(node.props.style) as Record<string, unknown>;

it("a tab's label stops growing where three still fit a phone, and never shrinks", async () => {
  await render(
    <Tabs value="a" onValueChange={() => {}}>
      <Tabs.List><Tabs.Trigger value="a"><Tabs.Trigger.Text>Overview</Tabs.Trigger.Text></Tabs.Trigger></Tabs.List>
    </Tabs>,
  );
  const label = screen.getByText("Overview").props;
  expect(label.maxFontSizeMultiplier).toBe(1.2);
  expect(label.adjustsFontSizeToFit).toBeUndefined();
});

it("joined toggles that do not fit go on to the next line", async () => {
  await render(
    <ToggleGroup testID="group" type="single" value="a" onValueChange={() => {}}>
      <ToggleGroupItem value="a"><Text>All</Text></ToggleGroupItem>
    </ToggleGroup>,
  );
  expect(styleOf(screen.getByTestId("group")).flexWrap).toBe("wrap");
});

it.each([
  [1, undefined],
  [3.1, "wrap"],
])("at %p a toast's action stands beside or under its words", async (scale, wrap) => {
  mockFontScale = scale;
  await render(<Notification />);
  await act(() =>
    globalUIStore.getState().show({ type: "info", title: "Moved to archive", action: { label: "Undo", onPress: () => {} } }),
  );
  const toast = screen.getByText("Moved to archive").parent!.parent!;
  expect(styleOf(toast).flexWrap).toBe(wrap);
  await act(() => globalUIStore.getState().hide());
});

describe("ButtonRow", () => {
  const row = (
    <ButtonRow testID="row">
      <Button text="Save" />
      <Button preset="ghost" text="Cancel" />
    </ButtonRow>
  );
  const labels = () => screen.getAllByText(/Save|Cancel/).map((label) => label.props.children);

  it("is a row from the start when the buttons fit", async () => {
    mockRow = { needed: 200, available: 300 };
    await render(row);
    expect(styleOf(screen.getByTestId("row"))).toMatchObject({
      flexDirection: "row",
      justifyContent: "flex-start",
      // On a phone a centered row without it grows past its parent and never stacks.
      maxWidth: "100%",
    });
  });

  it("is a column of full-width buttons in the written order when they do not", async () => {
    mockRow = { needed: 400, available: 300 };
    await render(row);
    expect(styleOf(screen.getByTestId("row"))).toMatchObject({ flexDirection: "column", alignItems: "stretch" });
    expect(labels()).toEqual(["Save", "Cancel"]);
    for (const button of screen.getAllByRole("button")) expect(styleOf(button).alignSelf).toBe("stretch");
  });

  it("is a row again when the window is wide enough", async () => {
    mockRow = { needed: 400, available: 300 };
    await render(row);
    // As wide as a parent that centers it, so it can see that there is room.
    expect(styleOf(screen.getByTestId("row"))).toMatchObject({ flexDirection: "column", alignSelf: "stretch" });
    mockWidth = 800;
    mockRow = { needed: 400, available: 700 };
    await screen.rerender(React.cloneElement(row));
    expect(styleOf(screen.getByTestId("row")).flexDirection).toBe("row");
  });

  it("takes half a pixel per button as rounding", async () => {
    mockRow = { needed: 301.5, available: 300 };
    const three = ["A", "B", "C"].map((text) => <Button key={text} text={text} />);
    await render(<ButtonRow testID="row">{three}</ButtonRow>);
    expect(styleOf(screen.getByTestId("row")).flexDirection).toBe("row");
  });

  it("does not stretch an icon button, or the buttons of a dialog opened from it", async () => {
    mockRow = { needed: 400, available: 300 };
    await render(
      <>
        <ButtonRow testID="row">
          <Dialog open>
            <Dialog.Trigger asChild><Button text="Open" /></Dialog.Trigger>
            <Dialog.Content><Button text="Inside" /></Dialog.Content>
          </Dialog>
          <IconButton icon="check" accessibilityLabel="Done" />
        </ButtonRow>
        <PortalHost />
      </>,
    );
    const buttonAround = (text: string) => screen.getByRole("button", { name: text, includeHiddenElements: true });
    expect(styleOf(buttonAround("Open")).alignSelf).toBe("stretch");
    expect(styleOf(buttonAround("Inside")).alignSelf).not.toBe("stretch");
    expect(styleOf(buttonAround("Done")).alignSelf).not.toBe("stretch");
  });

  it("leaves a row that wraps in its own way alone", async () => {
    mockRow = { needed: 400, available: 300 };
    await render(<ButtonRow testID="row" style={{ flexWrap: "wrap" }}><Button text="A" /><Button text="B" /></ButtonRow>);
    expect(styleOf(screen.getByTestId("row")).flexDirection).toBe("row");
  });
});

it("the kit's titles stop growing where the text under them is as large", async () => {
  await render(
    <>
      <EmptyState title="No messages yet" />
      <Dialog open><Dialog.Content><Dialog.Title>Dialog title</Dialog.Title></Dialog.Content></Dialog>
      <Drawer open><Drawer.Content><Drawer.Header title="Drawer title" /></Drawer.Content></Drawer>
      <PortalHost />
    </>,
  );
  for (const title of ["No messages yet", "Dialog title", "Drawer title"]) {
    expect(screen.getByText(title, { includeHiddenElements: true }).props.maxFontSizeMultiplier).toBe(2.4);
  }
});

it("a dialog title the app made larger grows no further than before", async () => {
  await render(
    <Dialog open><Dialog.Content><Dialog.Title style={{ fontSize: 29 }}>Large</Dialog.Title></Dialog.Content></Dialog>,
  );
  expect(screen.getByText("Large", { includeHiddenElements: true }).props.maxFontSizeMultiplier).toBe(2);
});

it.each([
  [1, 18, 20],
  [1.353, 18, 20],
  [3.1, 27, 30],
])("at %p an icon button's glyph is %p and a checkbox and a radio are %p", async (scale, glyph, box) => {
  mockFontScale = scale;
  await render(
    <>
      <IconButton icon="check" accessibilityLabel="Done" />
      <Checkbox testID="box" checked={false} onCheckedChange={() => {}} />
      <RadioGroup value="a" onValueChange={() => {}}><RadioGroup.Item testID="radio" value="a" /></RadioGroup>
    </>,
  );
  const icon = screen.getByTestId("icon-check", { includeHiddenElements: true });
  expect(icon.props.width ?? icon.props.size).toBe(glyph);
  // The button around the glyph does not grow.
  expect(styleOf(screen.getByLabelText("Done").children[0] as any).minWidth ?? 32).toBe(32);
  expect(styleOf(screen.getByTestId("radio")).minWidth).toBe(box);
  expect(styleOf(screen.getByTestId("box")).minWidth).toBe(box);
});
