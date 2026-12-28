import { StyleSheet, type StyleProp } from "react-native";

/**
 * A primitive's `style` flattened for spreading into a style object; a style
 * function (the primitives' pressed-state form) is dropped.
 */
export function flatStyle<T extends object>(style: StyleProp<T> | ((...args: never[]) => unknown)): T {
  return (style && typeof style !== "function" ? StyleSheet.flatten(style) : {}) as T;
}
