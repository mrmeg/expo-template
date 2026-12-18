import type { ViewStyle } from "react-native";

/** Styles that size a control from the space its parent offers, whatever their value. */
const PARENT_SIZED_KEYS = ["flex", "flexGrow", "flexShrink", "flexBasis", "aspectRatio"] as const;

/** Lengths that do the same when they are a percentage. */
const PERCENTAGE_KEYS = [
  "width", "minWidth", "maxWidth",
  "height", "minHeight", "maxHeight",
  "margin", "marginHorizontal", "marginVertical",
  "marginTop", "marginRight", "marginBottom", "marginLeft", "marginStart", "marginEnd",
] as const;

/**
 * Whether the caller's `style` is measured against the parent. An extra box in
 * between changes the answer: a surface with `flex: 1` would fill the alignment
 * wrapper's height, and `width: "100%"` would be 100% of the wrapper.
 */
export function isSizedByParent(style: ViewStyle | null | undefined): boolean {
  if (!style) return false;
  return (
    style.position === "absolute" ||
    PARENT_SIZED_KEYS.some((key) => style[key] != null) ||
    PERCENTAGE_KEYS.some((key) => {
      const value = style[key];
      return typeof value === "string" && value.endsWith("%");
    })
  );
}
