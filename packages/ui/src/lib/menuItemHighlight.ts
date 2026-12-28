/**
 * The highlighted state shared by menu and select items (`DropdownMenu` Item,
 * SubTrigger, CheckboxItem, RadioItem and `SelectItem`): one `muted` fill for
 * the item under the pointer, under arrow-key focus, or under the finger.
 *
 * Web: Radix moves DOM focus to the highlighted item on pointer move, arrow
 * keys and typeahead, and back to the content on pointer leave, so focus and
 * blur are the whole signal. It is React state, not a stylesheet, because
 * items only render once a menu opens on the client; the first (server)
 * render has nothing highlighted. Not gated on `:focus-visible`: hover must
 * highlight too.
 *
 * Native: the fill shows while pressed (and on hardware-keyboard focus), so
 * the press reads under Reduce Motion, where the scale does not run.
 *
 * Only while the menu is open: Radix Select moves closed content into a
 * detached fragment, where an item focused at close can miss its blur.
 */
import { useState } from "react";
import { type GestureResponderEvent, Platform, StyleSheet, type ViewStyle } from "react-native";
import { interaction } from "../constants/interaction";
import { spacing } from "../constants/spacing";
import { flatStyle } from "./flatStyle";

type Handler<E> = ((event: E) => void) | null | undefined;

interface MenuItemHighlightOptions<F, P> {
  /** The menu (or select) is open. */
  open: boolean;
  disabled?: boolean | null;
  /** Caller handlers, called after the highlight updates. */
  onFocus?: Handler<F>;
  onBlur?: Handler<F>;
  onPressIn?: Handler<P>;
  onPressOut?: Handler<P>;
  /**
   * Include `onPressIn` / `onPressOut` in the returned handlers, with these
   * extra ones (the press scale) run first. `null` leaves press events off,
   * for the web Select item, whose Radix `div` would put RN press props on
   * the DOM.
   */
  press: { onPressIn: () => void; onPressOut: () => void } | null;
}

export function useMenuItemHighlight<F = unknown, P = unknown>({
  open,
  disabled,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  press,
}: MenuItemHighlightOptions<F, P>) {
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);

  const focusHandlers = {
    onFocus: (event: F) => {
      setFocused(true);
      onFocus?.(event);
    },
    onBlur: (event: F) => {
      setFocused(false);
      onBlur?.(event);
    },
  };
  const pressHandlers = press
    ? {
      onPressIn: (event: P) => {
        setPressed(true);
        press.onPressIn();
        onPressIn?.(event);
      },
      onPressOut: (event: P) => {
        setPressed(false);
        press.onPressOut();
        onPressOut?.(event);
      },
    }
    : null;

  return {
    highlighted: open && !disabled && (focused || pressed),
    handlers: { ...focusHandlers, ...pressHandlers },
  };
}

/**
 * Native: an item closes its menu or select through `onOpenChange` alone. The
 * primitive's own `closeOnPress` clears the trigger position and content
 * layout first, and its Portal renders nothing without a trigger position, so
 * the list vanished instead of animating out. The position stays until the
 * next open measures the trigger again; the Content's unmount clears the
 * layout. Web closes through Radix, unchanged.
 */
export function nativeItemClose<P extends ((event: GestureResponderEvent) => void) | undefined>(
  onOpenChange: (open: boolean) => void,
  closeOnPress: boolean | undefined,
  onPress: P,
): { closeOnPress: boolean | undefined; onPress: P | ((event: GestureResponderEvent) => void) } {
  if (Platform.OS === "web") return { closeOnPress, onPress };
  return {
    closeOnPress: false,
    onPress: (event: GestureResponderEvent) => {
      if (closeOnPress !== false) onOpenChange(false);
      onPress?.(event);
    },
  };
}

/**
 * An item's style: its base, the highlighted fill, web pointer and focus
 * styles (the fill replaces the browser outline), the disabled fade, the
 * `inset` indent, then the caller's own style.
 */
export function menuItemStyle(
  base: ViewStyle,
  options: { highlighted: boolean; fill: string; disabled?: boolean | null; inset?: boolean; style?: unknown },
): ViewStyle {
  const { highlighted, fill, disabled, inset, style } = options;
  return {
    ...base,
    ...(highlighted && { backgroundColor: fill }),
    ...(Platform.OS === "web" && {
      cursor: disabled ? "not-allowed" : ("pointer" as any),
      outlineStyle: "none" as any,
      userSelect: "none" as any,
    }),
    ...(disabled && { opacity: interaction.disabledOpacity }),
    ...(inset && { paddingLeft: spacing.xl }),
    ...flatStyle<ViewStyle>(style as ViewStyle),
  };
}

export const menuItemStyles = /*#__PURE__*/ StyleSheet.create({
  // Native rows reach the touch target (44 pt iOS, 48 dp Android); web keeps
  // its compact pointer rows.
  item: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: spacing.sm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
    ...Platform.select({ web: null, default: { minHeight: spacing.touchTarget } }),
    backgroundColor: "transparent",
  },
  /** An item with a check or radio indicator in its left gutter. */
  indicatorItem: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: spacing.radiusSm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    ...Platform.select({ web: null, default: { minHeight: spacing.touchTarget } }),
    backgroundColor: "transparent",
  },
});

/** The left gutter that holds a check or radio indicator. */
export const menuIndicatorSlot: ViewStyle = {
  position: "absolute",
  left: spacing.sm,
  height: 14,
  width: 14,
  alignItems: "center",
  justifyContent: "center",
};
