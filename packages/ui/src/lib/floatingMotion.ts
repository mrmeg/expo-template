import { StyleSheet } from "react-native";
import { durations, easings } from "../constants/motion";
import { usePresence } from "../hooks/usePresence";
import { useReducedMotion } from "../hooks/useReduceMotion";
import type { MotionStyle } from "./MotionView";

/**
 * Presence and motion shared by the floating overlays (`DropdownMenu`,
 * `Select`, `Popover`): the layer fades and the card scales from 0.98.
 * Enter over `normal` with the enter easing, exit over `fast` with the exit
 * easing. Callers declare `transitionProperty` for the view's whole life
 * (Reanimated ignores one first declared with the value change); reduce motion
 * drops the duration, so every change is immediate.
 */
export function useFloatingMotion(open: boolean) {
  const reduceMotion = useReducedMotion();
  const presence = usePresence(open, reduceMotion ? 0 : durations.fast);
  const { shown } = presence;
  const transition: MotionStyle = reduceMotion
    ? {}
    : {
      transitionDuration: shown ? `${durations.normal}ms` : `${durations.fast}ms`,
      transitionTimingFunction: shown ? easings.enter : easings.exit,
    };
  const layerMotion: MotionStyle = { opacity: shown ? 1 : 0, transitionProperty: "opacity", ...transition };
  const cardMotion: MotionStyle = {
    transform: [{ scale: shown ? 1 : 0.98 }],
    transitionProperty: "transform",
    ...transition,
  };
  return { ...presence, transition, layerMotion, cardMotion };
}

/**
 * The overlay layer covers the screen but must not swallow touches around the
 * content; a style, not the deprecated `pointerEvents` prop (web warns and
 * lazily loads its warning module mid-render). While an overlay animates out,
 * nothing in it takes touches (`inert`), so the screen underneath does.
 */
export const floatingLayerStyles = /*#__PURE__*/ StyleSheet.create({
  passThrough: { pointerEvents: "box-none" },
  inert: { pointerEvents: "none" },
  // Keeps the fading layer above a sheet panel (`z-index: 1`) inside a `<dialog>`.
  webLayer: { zIndex: 50 },
});
