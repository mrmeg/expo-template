import { Platform } from "react-native";

/** The parts of a DOM key event read here. `any`, so a View's or a React `onKeyDown` both fit. */
type KeyDownHandler = ((event: any) => void) | null | undefined;

/**
 * Lets the Space key press a web control that is not a `<button>`.
 *
 * react-native-web renders `role="button"` as a real `<button>`, which the
 * browser presses on Space. A `Pressable` with any other role (`radio`, `tab`,
 * `checkbox`, `switch`, `option`) is a `<div>`, and react-native-web
 * answers only Enter there: Space did nothing but scroll the page. A keyboard
 * user expects Space on a radio, and in a group with nothing chosen yet it is
 * the standard way to choose the focused one.
 *
 * Space clicks the element, so it runs the same `onPress` as a pointer, once
 * per key press however long the key is held, and not at all while the control
 * is disabled. Pass your own `onKeyDown` to keep it: it runs first, and calling
 * `preventDefault()` in it stops the press. iOS and Android get your handler
 * back unchanged.
 *
 * ```tsx
 * <Pressable accessibilityRole="radio" aria-checked={on} onPress={choose} {...webSpacePress()} />
 * ```
 */
export function webSpacePress(onKeyDown?: KeyDownHandler): { onKeyDown?: (event: any) => void } {
  if (Platform.OS !== "web") return onKeyDown ? { onKeyDown } : {};
  return {
    onKeyDown: (event) => {
      onKeyDown?.(event);
      if (event.defaultPrevented || event.target !== event.currentTarget) return;
      if (event.key !== " " || event.altKey || event.ctrlKey || event.metaKey) return;
      // The browser already presses a real button.
      if (event.currentTarget.tagName === "BUTTON") return;
      event.preventDefault();
      // A click on a disabled one would go to a pressable around it.
      if (event.repeat || event.currentTarget.getAttribute("aria-disabled") === "true") return;
      event.currentTarget.click();
    },
  };
}
