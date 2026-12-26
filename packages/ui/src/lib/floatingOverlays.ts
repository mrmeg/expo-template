import { useEffect, useLayoutEffect, useRef } from "react";

const closers = new Set<() => void>();

/**
 * Closes every open `DropdownMenu`, `Popover`, `Select` and `Tooltip`.
 *
 * They are drawn above the whole app, not inside the screen that opened them,
 * and a navigator keeps that screen mounted under the next one. So a menu left
 * open when a link, a notification or browser Back changes the screen floats
 * over the new one. The kit knows no router: call this from the root layout
 * when the pathname changes.
 *
 * ```tsx
 * // Its own component, rendered once in the root layout, before the navigator.
 * function CloseOverlaysOnNavigate() {
 *   const pathname = usePathname();
 *   useEffect(() => closeFloatingOverlays(), [pathname]);
 *   return null;
 * }
 * ```
 *
 * Each closes as if the user had: it animates out and calls `onOpenChange`.
 * `Dialog`, `AlertDialog`, `Drawer` and `BottomSheet` stay open, since they can
 * hold input the user has not saved.
 */
export function closeFloatingOverlays(): void {
  for (const close of [...closers]) close();
}

/** Registers an overlay with `closeFloatingOverlays` for as long as it is open. */
export function useFloatingOverlay(open: boolean, close: () => void): void {
  const latest = useRef(close);
  // Before any effect runs, so a navigation in the same commit calls this one.
  useLayoutEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const run = () => latest.current();
    closers.add(run);
    return () => {
      closers.delete(run);
    };
  }, [open]);
}
