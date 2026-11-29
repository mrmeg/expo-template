import { useEffect, useRef, type ComponentRef, type Ref } from "react";
import { View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";
import { composeRefs } from "./composeRefs";

/** The style props a `MotionView` may transition (see `MotionStyle`). */
type MotionProperty = "opacity" | "transform" | "height";

/**
 * A `ViewStyle` plus the subset of CSS transition style props that
 * react-native-web (real CSS) and Reanimated 4's CSS transitions (native, UI
 * thread) both accept with the same names and value shapes:
 *
 * - `transitionProperty`: style prop names. Keep to single-word props
 *   (`opacity`, `transform`, and `height` on web): web wants
 *   `background-color`, native wants `backgroundColor`. Declare it for the
 *   view's whole life: Reanimated ignores a transition whose property is first
 *   declared in the same update as the value change (a browser honours it).
 * - `transitionDuration` / `transitionDelay`: `"200ms"` strings (web rejects
 *   bare numbers, Reanimated takes both). These may change in the same update
 *   as the value.
 * - `transitionTimingFunction`: the CSS keywords only (`easings` in
 *   `constants/motion`). Reanimated does not parse `"cubic-bezier(...)"`
 *   strings.
 */
export type MotionStyle = ViewStyle & {
  transitionProperty?: MotionProperty | MotionProperty[];
  transitionDuration?: `${number}ms`;
  transitionDelay?: `${number}ms`;
  transitionTimingFunction?: "linear" | "ease" | "ease-in" | "ease-in-out" | "ease-out";
};

declare const nativeAnimatedStyleBrand: unique symbol;

/**
 * A style the native animation engine owns: on native, the handle Reanimated's
 * `useAnimatedStyle` returns. Opaque to shared code, which only passes it to a
 * `MotionView`. Only `.native` files create one (`hooks/useCollapse.native`);
 * web never sees one.
 */
export type NativeAnimatedStyle = { readonly [nativeAnimatedStyleBrand]: true };

type ViewRef = ComponentRef<typeof View>;

export type MotionViewProps = Omit<ViewProps, "style"> & {
  style?:
    | StyleProp<MotionStyle>
    | NativeAnimatedStyle
    | ReadonlyArray<StyleProp<MotionStyle> | NativeAnimatedStyle>;
  ref?: Ref<ViewRef>;
  /**
   * One of this view's own transitions finished (not a descendant's, and not
   * one that was interrupted). The platform's signal that an exit has really
   * run, which a timer started at render time cannot know. Fires once per
   * transitioning property. Native needs Reanimated 4.6 or later; before that
   * it never fires, so pair it with a fallback timer (`usePresence` does).
   */
  onTransitionEnd?: () => void;
};

/**
 * A `View` whose `transition*` styles animate on every platform, with no
 * animation library in the web bundle.
 *
 * Web (and the type-level default): a plain `View`. react-native-web compiles
 * the `transition*` props to CSS, so the browser runs the transition.
 * `MotionView.native.tsx` is the Reanimated half.
 *
 * react-native-web does not forward `onTransitionEnd`, so the listener goes on
 * the DOM node. `transitionend` bubbles: without the target check, a
 * descendant's hover transition (a button inside a dialog) would read as this
 * view's exit finishing. The caller's `ref` is composed with the one this view
 * needs, so a Radix `asChild` slot still gets the node.
 */
export function MotionView({ onTransitionEnd, ref, style, ...props }: MotionViewProps) {
  const nodeRef = useRef<ViewRef>(null);

  useEffect(() => {
    const node = nodeRef.current as unknown as HTMLElement | null;
    if (!node || !onTransitionEnd || typeof node.addEventListener !== "function") return;
    const handle = (event: Event) => {
      if (event.target === node) onTransitionEnd();
    };
    node.addEventListener("transitionend", handle);
    return () => node.removeEventListener("transitionend", handle);
  }, [onTransitionEnd]);

  // No `NativeAnimatedStyle` reaches web: only native files create one.
  return <View ref={composeRefs(nodeRef, ref)} style={style as StyleProp<ViewStyle>} {...props} />;
}
