import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { AccessibilityInfo, findNodeHandle, Platform } from "react-native";

function moveFocus(ref: RefObject<unknown>, afterMs: number): () => void {
  const timer = setTimeout(() => {
    let handle: number | null | undefined;
    try {
      handle = findNodeHandle(ref.current as Parameters<typeof findNodeHandle>[0]);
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
  trigger: RefObject<unknown>,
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
