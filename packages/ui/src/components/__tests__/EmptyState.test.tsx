/**
 * EmptyState tests — the component is the default empty/error UI for
 * lists, search, and the Media tab's setup state. Cover the title-only,
 * with-description, with-icon, and with-action paths.
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { render, screen, fireEvent } from "@testing-library/react-native";

import { EmptyState } from "../EmptyState";
import { spacing } from "../../constants/spacing";

describe("EmptyState", () => {
  it("renders the title", async () => {
    await render(<EmptyState title="Nothing here" />);
    expect(screen.getByText("Nothing here")).toBeTruthy();
  });

  it("renders an optional description", async () => {
    await render(<EmptyState title="Nothing here" description="Try a different filter" />);
    expect(screen.getByText("Try a different filter")).toBeTruthy();
  });

  it("renders the icon when provided (the SVG root carries `icon-<name>`)", async () => {
    await render(<EmptyState title="No inbox" icon="info" />);
    // The glyph illustrates the title, so it is hidden from assistive tech;
    // include hidden elements to reach it.
    expect(screen.getByTestId("icon-info", { includeHiddenElements: true })).toBeTruthy();
  });

  it("calls onAction when the CTA button is pressed", async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState
        title="No items"
        actionLabel="Add one"
        onAction={onAction}
      />,
    );

    await fireEvent.press(screen.getByText("Add one"));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("centers the action button in wide containers", async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState
        title="No items"
        actionLabel="Add one"
        onAction={onAction}
      />,
    );

    expect(screen.getByRole("button").props.style).toMatchObject({
      alignSelf: "center",
    });
  });

  it("does not render an action button when only actionLabel is provided (action requires onAction too)", async () => {
    await render(<EmptyState title="No items" actionLabel="Add one" />);
    expect(screen.queryByText("Add one")).toBeNull();
  });

  it("does not apply the dashed border by default", async () => {
    const { toJSON } = await render(<EmptyState title="Nothing here" />);
    const container = toJSON() as unknown as { props: { style: StyleProp<ViewStyle> } };
    const flatStyle = (StyleSheet.flatten(container.props.style) ?? {}) as Record<string, unknown>;
    expect(flatStyle.borderStyle).toBeUndefined();
  });

  it("wraps in a dashed-border container when bordered is true", async () => {
    const { toJSON } = await render(<EmptyState title="Nothing here" bordered />);
    const container = toJSON() as unknown as { props: { style: StyleProp<ViewStyle> } };
    const flatStyle = (StyleSheet.flatten(container.props.style) ?? {}) as Record<string, unknown>;
    expect(flatStyle).toMatchObject({
      borderWidth: 1,
      borderStyle: "dashed",
    });
  });

  it("keeps the same padding with and without the border, as two axis longhands", async () => {
    for (const bordered of [false, true]) {
      const { toJSON, unmount } = await render(<EmptyState title="Nothing here" bordered={bordered} />);
      const container = toJSON() as unknown as { props: { style: StyleProp<ViewStyle> } };
      const flatStyle = (StyleSheet.flatten(container.props.style) ?? {}) as Record<string, unknown>;
      expect(flatStyle).toMatchObject({ paddingVertical: spacing.xl, paddingHorizontal: spacing.lg });
      // `bordered` used to add `padding` under these, which did nothing on
      // native and could win on a server-rendered web page (#257).
      expect(flatStyle.padding).toBeUndefined();
      await unmount();
    }
  });

  it("renders the icon inside a fixed-size media slot", async () => {
    await render(<EmptyState title="No inbox" icon="info" />);
    const icon = screen.getByTestId("icon-info", { includeHiddenElements: true });
    const wrapperStyle = StyleSheet.flatten(icon.parent?.props.style) as Record<string, unknown>;
    expect(wrapperStyle).toMatchObject({
      width: 56,
      height: 56,
    });
  });

  it("draws a bare glyph by default, with no muted tile behind the icon", async () => {
    await render(<EmptyState title="No inbox" icon="info" />);
    const icon = screen.getByTestId("icon-info", { includeHiddenElements: true });
    const wrapperStyle = StyleSheet.flatten(icon.parent?.props.style) as Record<string, unknown>;
    expect(wrapperStyle.backgroundColor).toBeUndefined();
    expect(wrapperStyle.borderRadius).toBeUndefined();
  });

  it("fills the icon slot with the muted rounded square when tile is set", async () => {
    await render(<EmptyState title="No inbox" icon="info" tile />);
    const icon = screen.getByTestId("icon-info", { includeHiddenElements: true });
    const wrapperStyle = StyleSheet.flatten(icon.parent?.props.style) as Record<string, unknown>;
    expect(wrapperStyle).toMatchObject({
      width: 56,
      height: 56,
      backgroundColor: "#F5F5F5",
      borderRadius: spacing.radiusMd,
    });
  });

  it("stays centered unless told otherwise, so an app that upgrades keeps its look", async () => {
    await render(<EmptyState title="No loans yet" description="Nothing out." testID="empty" />);
    expect(StyleSheet.flatten(screen.getByTestId("empty").props.style)).toMatchObject({
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.lg,
    });
    expect(StyleSheet.flatten(screen.getByText("No loans yet").props.style)).toMatchObject({ textAlign: "center" });
    expect(StyleSheet.flatten(screen.getByText("Nothing out.").props.style)).toMatchObject({ textAlign: "center", maxWidth: 280 });
  });

  it("starts every part on the gutter with align=\"leading\"", async () => {
    await render(
      <EmptyState
        align="leading"
        icon="info"
        title="No loans yet"
        description="Nothing out."
        actionLabel="Browse tools"
        onAction={() => {}}
        testID="empty"
      />,
    );
    expect(StyleSheet.flatten(screen.getByTestId("empty").props.style)).toMatchObject({
      alignItems: "flex-start",
      paddingHorizontal: spacing.screenPadding,
    });
    expect(StyleSheet.flatten(screen.getByText("No loans yet").props.style)).toMatchObject({ textAlign: "left" });
    expect(StyleSheet.flatten(screen.getByText("Nothing out.").props.style)).toMatchObject({ textAlign: "left" });
    expect(screen.getByRole("button").props.style).toMatchObject({ alignSelf: "flex-start" });
    const icon = screen.getByTestId("icon-info", { includeHiddenElements: true });
    expect(StyleSheet.flatten(icon.parent?.props.style)).toMatchObject({ width: "auto", height: "auto" });
  });

  it("puts testID on the root view", async () => {
    await render(<EmptyState title="No inbox" testID="inbox-empty" />);
    expect(screen.getByTestId("inbox-empty")).toBeTruthy();
  });
});
