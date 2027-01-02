/**
 * SwiftUI counts a caret's place in characters as a reader sees them: a flag or
 * a family emoji is one. JavaScript and Android count UTF-16 units.
 */
import { Platform } from "react-native";

/** Without `Intl.Segmenter` (Hermes): emoji, flags, accents. Scripts that stack other marks can be off by a few. */
const CHARACTER = /(?:\r\n|[\u{1F1E6}-\u{1F1FF}]{2}|[^])(?:[\u0300-\u036F\u1AB0-\u1AFF\u20D0-\u20FF\uFE00-\uFE0F\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]|\u200D[^])*/gu;

function characters(text: string): string[] {
  if (typeof Intl.Segmenter === "function") return Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);
  return text.match(CHARACTER) ?? [];
}

export function fromNativeOffset(text: string, offset: number): number {
  return Platform.OS === "ios" ? characters(text).slice(0, Math.max(0, offset)).join("").length : offset;
}

export function toNativeOffset(text: string, offset: number): number {
  return Platform.OS === "ios" ? characters(text.slice(0, offset)).length : offset;
}
