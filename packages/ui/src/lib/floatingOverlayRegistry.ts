/**
 * The open overlays `closeFloatingOverlays` closes. Internal: the exports map
 * blocks it, so `lib/floatingOverlays` can be public without this hook.
 */
import { useEffect, useLayoutEffect, useRef } from "react";

/** `popup`: a menu, popover, select or tooltip. `dialog`: `Dialog` and `AlertDialog`. */
export type FloatingOverlayKind = "popup" | "dialog";

const closers: Record<FloatingOverlayKind, Set<() => void>> = { popup: new Set(), dialog: new Set() };

export function closeOpenOverlays(kind: FloatingOverlayKind): void {
  for (const close of [...closers[kind]]) close();
}

/** Registers an overlay with `closeFloatingOverlays` for as long as it is open. */
export function useFloatingOverlay(open: boolean, close: () => void, kind: FloatingOverlayKind = "popup"): void {
  const latest = useRef(close);
  // Before any effect runs, so a navigation in the same commit calls this one.
  useLayoutEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const run = () => latest.current();
    const registered = closers[kind];
    registered.add(run);
    return () => {
      registered.delete(run);
    };
  }, [open, kind]);
}
