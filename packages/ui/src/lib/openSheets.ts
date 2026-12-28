import { useEffect, useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * How many `BottomSheet`s are open, for the `Screen` they are written in.
 *
 * An Android sheet draws in its own window but stays in the screen's React
 * tree, so a touch in it is also offered to the screen's `ScrollView`, which
 * takes it when a field has focus and taps are `"handled"`. The Back swipe that
 * hides the keyboard is such a touch, and its cancel never reaches React
 * (`@expo/ui` hosts the sheet in Compose, which sends one React Native does not
 * recognise). The scroll view then still holds that touch when the sheet is
 * gone, and nothing inside it gets the next tap. So `Screen` takes no taps
 * while a sheet is open; it cannot be touched then anyway. Internal (the
 * exports map blocks it).
 */
let count = 0;
const listeners = new Set<() => void>();

function change(by: number) {
  count += by;
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isOpen = () => count > 0;
const isOpenOnServer = () => false;

/** Counts this sheet for as long as it is open. Android only: elsewhere no touch is lost. */
export function useCountOpenSheet(open: boolean) {
  useEffect(() => {
    if (!open || Platform.OS !== "android") return;
    change(1);
    return () => change(-1);
  }, [open]);
}

/** Whether a `BottomSheet` is open. Always `false` off Android. */
export function useSheetIsOpen(): boolean {
  return useSyncExternalStore(subscribe, isOpen, isOpenOnServer);
}
