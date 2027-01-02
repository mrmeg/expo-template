/**
 * Controls at the largest text size: tab labels stay whole, joined toggles stay
 * on screen, and a toast's action does not squeeze its words.
 */
import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { Notification } from "../Notification";
import { Tabs } from "../Tabs";
import { ToggleGroup, ToggleGroupItem } from "../ToggleGroup";
import { globalUIStore } from "../../state/globalUIStore";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
afterEach(() => {
  mockFontScale = 1;
});
const styleOf = (node: any) => StyleSheet.flatten(node.props.style) as Record<string, unknown>;

it.each([
  [1, undefined],
  [3.1, true],
])("at %p a tab's label shrinks to its share of the row: %p", async (scale, shrinks) => {
  mockFontScale = scale;
  await render(
    <Tabs value="a" onValueChange={() => {}}>
      <Tabs.List><Tabs.Trigger value="a"><Tabs.Trigger.Text>Overview</Tabs.Trigger.Text></Tabs.Trigger></Tabs.List>
    </Tabs>,
  );
  const label = screen.getByText("Overview").props;
  expect(label.adjustsFontSizeToFit).toBe(shrinks);
  // Never under the size it has at normal text.
  expect(label.maxFontSizeMultiplier * (label.minimumFontScale ?? 0.5)).toBe(1);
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
