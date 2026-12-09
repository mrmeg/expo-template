/**
 * SectionHeader tests — the title -> description composition primitive.
 * Covers the default leading alignment, the centered variant, rendering with
 * only the required `title`, and that nothing is drawn above the title.
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { SectionHeader } from "../SectionHeader";

function flattenStyle(text: string) {
  return StyleSheet.flatten(screen.getByText(text).props.style) as Record<string, unknown>;
}

describe("SectionHeader", () => {
  it("renders title and description", async () => {
    await render(
      <SectionHeader
        title="Simple, transparent plans"
        description="Pick the plan that fits your team."
      />,
    );

    expect(screen.getByText("Simple, transparent plans")).toBeTruthy();
    expect(screen.getByText("Pick the plan that fits your team.")).toBeTruthy();
  });

  it("renders with only the required title, with no gap left for a description", async () => {
    await render(<SectionHeader title="Just a title" />);

    expect(flattenStyle("Just a title").marginBottom).toBeUndefined();
  });

  it("draws nothing above the title", async () => {
    await render(<SectionHeader testID="header" title="Plans" description="Pick one." />);

    // The title is the block's first child: there is no label slot above it.
    const [first] = screen.getByTestId("header").children;
    expect(typeof first === "string" ? first : first.props.children).toBe("Plans");
  });

  it("centers text and constrains description width when align is center", async () => {
    await render(
      <SectionHeader
        align="center"
        title="Centered title"
        description="Centered description text"
      />,
    );

    expect(flattenStyle("Centered title").textAlign).toBe("center");

    const descriptionStyle = flattenStyle("Centered description text");
    expect(descriptionStyle.textAlign).toBe("center");
    expect(descriptionStyle.maxWidth).toBe(560);
  });

  it("does not constrain description width in the default leading alignment", async () => {
    await render(<SectionHeader title="Leading title" description="Leading description" />);

    const descriptionStyle = flattenStyle("Leading description");
    expect(descriptionStyle.maxWidth).toBeUndefined();
    expect(descriptionStyle.textAlign).toBe("left");
  });
});
