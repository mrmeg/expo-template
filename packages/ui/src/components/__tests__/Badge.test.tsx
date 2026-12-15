/**
 * Badge tests — every variant renders its children and the component
 * accepts plain string and mixed primitive children.
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { Badge, type BadgeVariant } from "../Badge";

describe("Badge", () => {
  const variants: BadgeVariant[] = ["default", "secondary", "outline", "destructive"];

  it.each(variants)("renders the %s variant with text children", async (variant) => {
    await render(<Badge variant={variant} text={`badge-${variant}`} />);
    expect(screen.getByText(`badge-${variant}`)).toBeTruthy();
  });

  it("renders the default variant when no variant is supplied", async () => {
    await render(<Badge text="plain" />);
    expect(screen.getByText("plain")).toBeTruthy();
  });

  it("renders adjacent number and string children as badge text", async () => {
    await render(<Badge variant="outline">{[4, " components"]}</Badge>);
    expect(screen.getByText("4 components")).toBeTruthy();
  });

  describe("Alignment in the parent", () => {
    function getAlignWrapper() {
      const badge = screen.getByTestId("badge");
      const wrapper = badge.parent;
      if (!wrapper) throw new Error("Badge has no alignment wrapper");
      return {
        badge,
        wrapper,
        wrapperStyle: (StyleSheet.flatten(wrapper.props.style) ?? {}) as Record<string, unknown>,
        badgeStyle: StyleSheet.flatten(badge.props.style) as Record<string, unknown>,
      };
    }

    it.each(["center", "flex-end"] as const)(
      "follows a parent with alignItems %s instead of pinning to the start",
      async (alignItems) => {
        await render(
          <View testID="parent" style={{ flex: 1, alignItems }}>
            <Badge testID="badge" text="Paid" />
          </View>
        );

        const { wrapper, wrapperStyle, badgeStyle } = getAlignWrapper();
        expect(wrapper.parent?.props.testID).toBe("parent");
        expect(wrapperStyle.alignSelf).toBeUndefined();
        expect(wrapperStyle.display).toBeUndefined();
        expect(badgeStyle.alignSelf).toBe("flex-start");
      }
    );

    it("stays content-sized at the start in a default stretch column", async () => {
      await render(
        <View testID="parent">
          <Badge testID="badge" text="Paid" />
        </View>
      );

      const { wrapper, wrapperStyle, badgeStyle } = getAlignWrapper();
      expect(wrapper.parent?.props.testID).toBe("parent");
      expect(wrapperStyle.alignSelf).toBeUndefined();
      expect(wrapperStyle.display).toBeUndefined();
      expect(badgeStyle.alignSelf).toBe("flex-start");
    });

    it("stays content-sized in a row parent", async () => {
      await render(
        <View testID="parent" style={{ flexDirection: "row" }}>
          <Badge testID="badge" text="Paid" />
        </View>
      );

      const { wrapper, wrapperStyle, badgeStyle } = getAlignWrapper();
      expect(wrapper.parent?.props.testID).toBe("parent");
      expect(wrapperStyle.alignSelf).toBeUndefined();
      expect(wrapperStyle.display).toBeUndefined();
      expect(badgeStyle.alignSelf).toBe("flex-start");
    });

    it("keeps the wrapper layout-only while the badge keeps accessibilityRole and testID", async () => {
      await render(<Badge testID="badge" text="Paid" />);

      const { badge, wrapper } = getAlignWrapper();
      expect(wrapper.props.accessibilityRole).toBeUndefined();
      expect(wrapper.props.accessible).toBeUndefined();
      expect(wrapper.props.testID).toBeUndefined();
      expect(badge.props.accessibilityRole).toBe("text");
      expect(badge.props.testID).toBe("badge");
    });

    it.each(["flex-start", "center", "flex-end", "stretch", "auto"] as const)(
      "an explicit style.alignSelf %s wins over the parent's alignItems",
      async (alignSelf) => {
        await render(
          <View style={{ alignItems: "center" }}>
            <Badge testID="badge" text="Paid" style={{ alignSelf }} />
          </View>
        );

        const { wrapperStyle, badgeStyle } = getAlignWrapper();
        expect(wrapperStyle.display).toBe("contents");
        expect(badgeStyle.alignSelf).toBe(alignSelf);
      }
    );

    it.each([
      { flex: 1 },
      { flexGrow: 1 },
      { flexGrow: 1, flexBasis: 120 },
      { flexShrink: 1 },
      { flexBasis: "50%" },
      { aspectRatio: 1 },
      { width: "100%" },
      { minWidth: "50%" },
      { maxWidth: "50%" },
      { minHeight: "50%" },
      { marginHorizontal: "5%" },
      { position: "absolute", top: 8, left: 8 },
    ] satisfies ViewStyle[])("lays a badge with %j out as a direct child of the parent", async (style) => {
      await render(
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Badge testID="badge" text="Paid" style={[{ marginTop: 4 }, style]} />
        </View>
      );

      const { wrapperStyle, badgeStyle } = getAlignWrapper();
      expect(wrapperStyle).toEqual({ display: "contents" });
      expect(badgeStyle.alignSelf).toBe("flex-start");
    });

    it.each([
      { width: 200 },
      { minWidth: 120 },
      { maxWidth: 240 },
      { height: 28 },
      { margin: 12 },
      { paddingHorizontal: "5%" },
      { backgroundColor: "#123456" },
    ] satisfies ViewStyle[])("a badge with %j still follows the parent's alignItems", async (style) => {
      await render(
        <View style={{ alignItems: "center" }}>
          <Badge testID="badge" text="Paid" style={style} />
        </View>
      );

      expect(getAlignWrapper().wrapperStyle.display).toBeUndefined();
    });
  });
});
