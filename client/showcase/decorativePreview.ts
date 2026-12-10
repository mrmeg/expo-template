import { Platform } from "react-native";

/**
 * Props for the well that shows a live preview as a thumbnail inside a link
 * card (the Explore rail and spotlight, the components gallery).
 *
 * The well's style already passes presses through to the card
 * (`pointerEvents: "none"`). On web that does not keep Tab or a screen reader
 * out: the `Switch` or `Button` in the preview stayed a stop of its own inside
 * the link. `inert` takes the whole preview out of both. The card's label
 * names the component, and the detail screen is where the instances are live.
 * Native needs nothing: the card is one accessible element there.
 */
export function decorativePreviewProps(): { inert?: boolean } {
  return Platform.OS === "web" ? { inert: true } : {};
}
