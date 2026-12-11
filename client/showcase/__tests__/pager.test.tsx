/**
 * Pager: side by side at standard text sizes, stacked at accessibility sizes,
 * where half the width cut a page name to "Check..".
 */

import React from "react";
import { Dimensions, StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { Pager } from "../Pager";

const window = { width: 390, height: 844, scale: 3 };

function setFontScale(fontScale: number) {
  jest.spyOn(Dimensions, "get").mockReturnValue({ ...window, fontScale });
}

afterEach(() => {
  jest.restoreAllMocks();
});

const next = { label: "Checkbox", href: "/components/Checkbox" };
const previous = { label: "Button", href: "/components/Button" };

describe("Pager", () => {
  it("keeps the two links side by side, one line each, at standard text sizes", async () => {
    setFontScale(1);
    await render(<Pager previous={previous} next={next} testID="pager" />);

    expect(StyleSheet.flatten(screen.getByTestId("pager").props.style).flexDirection).toBe("row");
    expect(screen.getByText("Checkbox").props.numberOfLines).toBe(1);
    expect(screen.getByText("Button").props.numberOfLines).toBe(1);
  });

  it("holds the absent side's half, so a lone Next stays on the right", async () => {
    setFontScale(1);
    await render(<Pager next={next} testID="pager" />);
    expect(screen.getByTestId("pager").children).toHaveLength(2);
  });

  it("stacks the links and lets their names wrap at accessibility text sizes", async () => {
    setFontScale(2);
    await render(<Pager next={next} testID="pager" />);

    const pager = screen.getByTestId("pager");
    expect(StyleSheet.flatten(pager.props.style).flexDirection).toBe("column");
    expect(pager.children).toHaveLength(1);
    expect(screen.getByText("Checkbox").props.numberOfLines).toBeUndefined();
    // Full width, sized by its text: `flex: 1` would collapse it in a column.
    expect(StyleSheet.flatten(screen.getByTestId("pager-next").props.style).flex).toBeUndefined();
  });
});
