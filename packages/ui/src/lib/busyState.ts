import { Platform } from "react-native";

/**
 * `accessibilityState.busy` for a control that shows a spinner.
 *
 * On Android, React Native (0.88) speaks `busy` by writing "busy" into the
 * view's content description, next to `accessibilityLabel` if there is one.
 * When `busy` turns false with no label to write, it leaves the old
 * description in place, so a control named only by its children ("Save
 * changes") is called "busy" for as long as it stays mounted, and so is an
 * element React later puts in the same native view. So without a label Android
 * is not told at all: the control keeps its name, and `disabled` still says it
 * cannot be pressed. iOS and web say `busy` without touching the name.
 *
 * Reads `Platform.OS` at call time so per-test platform flips apply.
 */
export function busyState(busy: boolean, label: string | undefined): boolean | undefined {
  return Platform.OS === "android" && !label ? undefined : busy;
}

/**
 * The same on web, where react-native-web drops `accessibilityState` and only
 * `aria-*` props reach the page. Spread it before the caller's props, so an
 * `aria-busy` of theirs wins. Nothing on native: React Native reads `aria-busy`
 * into the state above, past the Android rule.
 */
export function webBusy(busy: boolean): { "aria-busy"?: boolean } | null {
  return Platform.OS === "web" && busy ? { "aria-busy": true } : null;
}
