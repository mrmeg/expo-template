/**
 * StatCard tests — the dashboard stat idiom. Covers the value/unit render,
 * the three change directions (color + trend icon), and the optional
 * pressable behavior it delegates to Card.
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import { cleanup, render, screen, fireEvent } from "@testing-library/react-native";

import { StatCard } from "../StatCard";
import { EyebrowText } from "../StyledText";
import { spacing } from "../../constants/spacing";
import { applyLook, classicLook, lumenLook, refinedLook } from "../../state/looks";
import { useThemeStore } from "../../state/themeStore";

function flattenStyle(text: string) {
  return StyleSheet.flatten(screen.getByText(text).props.style) as Record<string, unknown>;
}

describe("StatCard", () => {
  it("renders the label and value", async () => {
    await render(<StatCard label="Revenue" value="48.2" />);

    expect(screen.getByText("Revenue")).toBeTruthy();
    expect(screen.getByText("48.2")).toBeTruthy();
  });

  it("renders a numeric value", async () => {
    await render(<StatCard label="Active Users" value={1204} />);

    expect(screen.getByText("1204")).toBeTruthy();
  });

  it("renders the unit suffix beside the value", async () => {
    await render(<StatCard label="Revenue" value="48.2" unit="k" />);

    expect(screen.getByText("k")).toBeTruthy();
  });

  it("does not render a unit when none is provided", async () => {
    await render(<StatCard label="Revenue" value="48.2" />);

    expect(screen.queryByText("k")).toBeNull();
  });

  it("colors an 'up' change with the success color and shows a trend icon", async () => {
    await render(
      <StatCard label="Revenue" value="48.2" change={{ value: "+12.5%", direction: "up" }} />,
    );

    expect(flattenStyle("+12.5%").color).toBe("#15803D");
    expect(screen.getByTestId("icon-trending-up", { includeHiddenElements: true })).toBeTruthy();
  });

  it("colors a 'down' change with the destructive color and shows a trend icon", async () => {
    await render(
      <StatCard label="Refunds" value="182" change={{ value: "-4.1%", direction: "down" }} />,
    );

    expect(flattenStyle("-4.1%").color).toBe("#DC2626");
    expect(screen.getByTestId("icon-trending-down", { includeHiddenElements: true })).toBeTruthy();
  });

  it("colors a 'neutral' change with the muted text color and shows no trend icon", async () => {
    await render(
      <StatCard label="Active Users" value="1,204" change={{ value: "No change", direction: "neutral" }} />,
    );

    expect(flattenStyle("No change").color).toBe("#525252");
    expect(screen.queryByTestId(/^icon-trending-/, { includeHiddenElements: true })).toBeNull();
  });

  it("does not render a change line when none is provided", async () => {
    await render(<StatCard label="Revenue" value="48.2" />);

    expect(screen.queryByTestId(/^icon-/, { includeHiddenElements: true })).toBeNull();
  });

  it("fires onPress when pressed", async () => {
    const onPress = jest.fn();
    await render(<StatCard label="Orders" value="342" onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is not pressable when onPress is omitted", async () => {
    await render(<StatCard label="Orders" value="342" />);

    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("StatCard label and the eyebrow treatment", () => {
  afterEach(async () => {
    await cleanup();
    useThemeStore.getState().setTreatments({});
  });

  it("keeps the label as written by default (sentence)", async () => {
    await render(<StatCard label="Active users" value="2,481" />);
    expect(flattenStyle("Active users").textTransform).toBeUndefined();
  });

  it("uppercases and tracks the label under eyebrow: uppercase", async () => {
    useThemeStore.getState().setTreatments({ eyebrow: "uppercase" });
    await render(<StatCard label="Active users" value="2,481" />);
    expect(flattenStyle("Active users").textTransform).toBe("uppercase");
    expect(flattenStyle("Active users").letterSpacing).toBe(0.96);
  });

  it.each(["sentence", "uppercase"] as const)(
    "draws the label exactly as the eyebrow text role does under %s",
    async (treatment) => {
      useThemeStore.getState().setTreatments({ eyebrow: treatment });
      await render(
        <>
          <StatCard label="Card label" value="1" />
          <EyebrowText selectable={false}>Plain label</EyebrowText>
        </>,
      );
      const { color: _cardColor, ...card } = flattenStyle("Card label");
      const { color: _plainColor, ...plain } = flattenStyle("Plain label");
      expect(card).toEqual(plain);
    },
  );
});

describe("StatCard value and unit spacing, baseline, and wrap", () => {
  afterEach(async () => {
    await cleanup();
    applyLook(refinedLook);
  });

  it("places the unit a word space from the value on the same baseline and allows wrapping", async () => {
    await render(<StatCard label="Open orders" value="14" unit="to ship" />);

    const valueNode = screen.getByText("14");
    const unitNode = screen.getByText("to ship");
    const rowStyle = StyleSheet.flatten(valueNode.parent!.props.style) as Record<string, unknown>;
    const unitStyle = StyleSheet.flatten(unitNode.props.style) as Record<string, unknown>;
    const valueStyle = StyleSheet.flatten(valueNode.props.style) as Record<string, unknown>;

    expect(rowStyle).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      columnGap: spacing.sm,
    });
    // Spacing scale step ~1/4 of the xxl (28) value font size (spacing.sm = 8 vs 7).
    expect(Math.abs((rowStyle.columnGap as number) - (valueStyle.fontSize as number) / 4)).toBeLessThanOrEqual(1);
    // Unit sits flush on wrap (no hard-coded left/bottom margin hack).
    expect(unitStyle.marginLeft).toBeUndefined();
    expect(unitStyle.marginBottom).toBeUndefined();
  });

  it.each([
    ["Refined", refinedLook],
    ["Lumen", lumenLook],
    ["Classic", classicLook],
  ] as const)("keeps baseline alignment, spacing, and wrap under the %s look", async (_name, look) => {
    applyLook(look);
    await render(<StatCard label="Open orders" value="14" unit="to ship" />);

    const rowStyle = StyleSheet.flatten(screen.getByText("14").parent!.props.style) as Record<string, unknown>;
    expect(rowStyle).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      columnGap: spacing.sm,
    });
  });
});
