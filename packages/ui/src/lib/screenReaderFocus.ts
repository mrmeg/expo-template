import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { AccessibilityInfo, findNodeHandle, Platform } from "react-native";

function moveFocus(ref: RefObject<unknown> | undefined, afterMs: number, wanted = () => true): () => void {
  const timer = setTimeout(() => {
    if (!wanted()) return;
    let handle: number | null | undefined;
    try {
      handle = findNodeHandle((ref?.current ?? null) as Parameters<typeof findNodeHandle>[0]);
    } catch {
      // An `asChild` trigger can expose an object of its own in place of a view.
    }
    if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
  }, afterMs);
  return () => clearTimeout(timer);
}

/**
 * Native: puts VoiceOver's and TalkBack's focus on `content` when it opens and on
 * `trigger` when it closes, as the `@rn-primitives` overlays do. Without a trigger
 * the system chooses. The web has `useWebModalFocus`. Internal (the exports map
 * blocks it).
 */
export function useScreenReaderFocus(
  open: boolean,
  content: RefObject<unknown>,
  trigger: RefObject<unknown> | undefined,
  enterMs: number,
): void {
  const wasOpen = useRef(false);
  // 50 ms, as in the primitives: the portal and the page behind commit first.
  const move = useEffectEvent((to: "content" | "trigger") =>
    to === "content" ? moveFocus(content, enterMs + 50) : moveFocus(trigger, 50),
  );
  useEffect(() => {
    if (Platform.OS === "web" || open === wasOpen.current) return undefined;
    wasOpen.current = open;
    return move(open ? "content" : "trigger");
  }, [open]);
}

/** The overlays on screen that `useReturnFocus` serves, numbered as they came. */
const showing = new Set<number>();
let count = 0;

/**
 * Native: puts the screen reader's focus on `target` once an overlay that was
 * `shown` is gone, also when the app unmounts it while it is open. Neither
 * platform says which view had that focus before, so the app has to. Without a
 * `target` it does nothing, nor when an overlay that came later is on screen: the
 * focus is in there.
 */
export function useReturnFocus(shown: boolean, target: RefObject<unknown> | undefined): void {
  const cancel = useRef<(() => void) | undefined>(undefined);
  const giveBack = useEffectEvent((own: number) => {
    if (target) cancel.current = moveFocus(target, 50, () => ![...showing].some((other) => other > own));
  });
  useEffect(() => {
    if (Platform.OS === "web" || !shown) return undefined;
    // Opened again before the focus went back.
    cancel.current?.();
    const own = ++count;
    showing.add(own);
    return () => {
      showing.delete(own);
      giveBack(own);
    };
  }, [shown]);
}
