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
