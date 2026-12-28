import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";

/**
 * Tells the scrolling `Screen`s around a `BottomSheet` that it is open.
 *
 * An Android sheet draws in its own window but stays in the screen's React
 * tree, so a touch in it is also offered to the screen's `ScrollView`, which
 * takes it when a field has focus and taps are `"handled"`. The Back swipe that
 * hides the keyboard is such a touch, and its cancel never reaches React
 * (`@expo/ui` hosts the sheet in Compose, which sends one React Native does not
 * recognise). The scroll view then still holds that touch when the sheet is
 * gone, and nothing inside it gets the next tap. So a `Screen` takes no taps
 * while a sheet in it is open; it cannot be touched then anyway. Internal (the
 * exports map blocks it).
 */
type CountSheet = (by: 1 | -1) => void;

export const SheetHostContext = createContext<CountSheet | null>(null);

/** For `Screen`: whether a sheet inside it is open, and the value for `SheetHostContext`. */
export function useSheetHost(): { sheetIsOpen: boolean; countSheet: CountSheet } {
  const outer = useContext(SheetHostContext);
  const [count, setCount] = useState(0);
  const countSheet = useCallback<CountSheet>(
    (by) => {
      setCount((current) => current + by);
      outer?.(by);
    },
    [outer],
  );
  return { sheetIsOpen: count > 0, countSheet };
}

/** For the sheet's content, while it is open. Android only: elsewhere no touch is lost. */
export function useCountOpenSheet(open: boolean) {
  const countSheet = useContext(SheetHostContext);
  useEffect(() => {
    if (!open || !countSheet || Platform.OS !== "android") return;
    countSheet(1);
    return () => countSheet(-1);
  }, [open, countSheet]);
}
