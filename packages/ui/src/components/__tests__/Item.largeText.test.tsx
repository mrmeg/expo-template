/**
 * Item at the system text sizes: rows keep their one-line layout up to iOS's
 * largest standard size (1.353) and wrap past it, so trailing content too wide
 * to sit beside the title moves under it instead of squeezing the title.
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { Item, ItemActions, ItemContent, ItemTitle } from "../Item";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));

async function renderRow() {
  await render(
    <Item testID="row">
      <ItemContent>
        <ItemTitle testID="title">Mode</ItemTitle>
      </ItemContent>
      <ItemActions>
        <ItemTitle testID="value">Development</ItemTitle>
      </ItemActions>
    </Item>,
  );
  const row = screen.getByTestId("row");
  // The title's and the value's host parents: ItemContent's View and ItemActions' View.
  const content = screen.getByTestId("title").parent!;
  const actions = screen.getByTestId("value").parent!;
  return {
    row: StyleSheet.flatten(row.props.style),
    content: StyleSheet.flatten(content.props.style),
    actions: StyleSheet.flatten(actions.props.style),
  };
}

describe("Item at large text sizes", () => {
  afterEach(() => {
    mockFontScale = 1;
  });

  it.each([1, 1.353])("keeps one line at font scale %p", async (scale) => {
    mockFontScale = scale;
    const { row, content, actions } = await renderRow();
    expect(row.flexWrap).toBeUndefined();
    expect(content.flex).toBe(1);
    expect(content.flexBasis).toBeUndefined();
    expect(actions.flexShrink).toBeUndefined();
  });

  it("wraps past them: the title keeps half the row and the trailing content may move under it", async () => {
    mockFontScale = 3.1;
    const { row, content, actions } = await renderRow();
    expect(row.flexWrap).toBe("wrap");
    expect(content.flexBasis).toBe("50%");
    expect(content.flex).toBe(1);
    expect(actions.flexShrink).toBe(1);
    expect(actions.maxWidth).toBe("100%");
  });
});
