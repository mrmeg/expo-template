import { TextStyle } from "react-native";
import { type NativeTextFieldProps } from "../../components/nativeTextField";

/**
 * Write the `@expo/ui` observable text buffer. `set()` is the React
 * Compiler-friendly writer (`@expo/ui` >= 56.0.17); earlier releases in the
 * peer range only have the `value` setter, which calls the same native
 * `setValue`. Kept outside the component so the compiler doesn't see a hook
 * result being mutated, which made it skip `NativeTextInput` entirely.
 */
export function writeNativeText(
  state: { value: string; set?: (value: string) => void },
  text: string
): void {
  if (typeof state.set === "function") {
    state.set(text);
  } else {
    state.value = text;
  }
}

type NativeFontWeight = NonNullable<NonNullable<NativeTextFieldProps["textStyle"]>["fontWeight"]>;

const NATIVE_FONT_WEIGHTS: ReadonlySet<string> = new Set([
  "normal", "bold", "100", "200", "300", "400", "500", "600", "700", "800", "900",
]);

export function normalizeNativeFontWeight(weight: TextStyle["fontWeight"]): NativeFontWeight | undefined {
  if (weight == null) return undefined;
  const key = String(weight);
  return NATIVE_FONT_WEIGHTS.has(key) ? (key as NativeFontWeight) : undefined;
}

export function normalizeNativeTextAlign(
  align: TextStyle["textAlign"] | NativeTextFieldProps["textAlign"],
): NativeTextFieldProps["textAlign"] {
  if (align === "start") return "left";
  if (align === "end") return "right";
  return align;
}

export function numericPadding(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

/** The `style` keys a native field's RN surface takes: its appearance, then its layout. */
export const NATIVE_SURFACE_KEYS = [
  "backgroundColor", "borderColor", "borderTopColor", "borderBottomColor", "borderLeftColor",
  "borderRightColor", "borderStartColor", "borderEndColor",
  "borderWidth", "borderTopWidth", "borderBottomWidth", "borderLeftWidth", "borderRightWidth",
  "borderStartWidth", "borderEndWidth",
  "borderRadius", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius",
  "borderBottomRightRadius", "borderTopStartRadius", "borderTopEndRadius", "borderBottomStartRadius",
  "borderBottomEndRadius", "borderStyle", "opacity",
  "maxHeight", "width", "minWidth", "maxWidth",
  "margin", "marginHorizontal", "marginVertical", "marginTop", "marginBottom", "marginLeft",
  "marginRight", "marginStart", "marginEnd",
  "alignSelf", "flex", "flexGrow", "flexShrink", "flexBasis",
];

/** The entries of `source` under `keys` that are set, in `keys` order. */
export function pickDefined(source: object, keys: readonly string[]): Record<string, unknown> {
  const record = source as Record<string, unknown>;
  return Object.fromEntries(keys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]));
}
