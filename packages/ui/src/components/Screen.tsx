import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../hooks/useTheme";
import { useWindowInsets } from "../hooks/useWindowInsets";
import { spacing } from "../constants/spacing";
import { useScreenBackdrop } from "../state/screenBackdrop";
import { useScreenChrome, useScreenScrollHandler } from "../state/screenChrome";
import { useWebDocumentScrollPage } from "../state/webDocumentScroll";
import { SheetHostContext, useSheetHost } from "../lib/sheetHost";
import { webDocumentScrollPageDataSet } from "../lib/webDocumentScroll";

export type ScreenEdge = "top" | "bottom" | "left" | "right";
export type ScreenEdges = ReadonlyArray<ScreenEdge>;

export interface ScreenProps {
  /**
   * Which safe-area edges this screen owns. Required, with no default, so a
   * screen never pads an edge a navigator already insets: under a Stack header
   * pass `["bottom"]`; above a tab bar `["top"]`; inside a modal or form sheet
   * `["bottom"]`; a headerless full screen `["top", "bottom"]`; `[]` when the
   * navigator owns both.
   */
  edges: ScreenEdges;
  /**
   * `true` renders a `ScrollView` and puts the inset padding on its content
   * container, so content starts clear of the island / home indicator but
   * scrolls under them. `false` (default) renders a `View` padded on itself.
   *
   * On web under `<UIProvider webDocumentScroll>` it renders a page the
   * browser scrolls instead: an outer `View` (`style`, `testID`) around a
   * content `View` (`contentContainerStyle` plus the insets), with no scroll
   * view of its own, so mobile browsers collapse their toolbars. `scrollProps`
   * and `scrollComponent` do not apply there; listen on `window` for scroll.
   */
  scroll?: boolean;
  /**
   * Extra `ScrollView` props when `scroll` is set (`refreshControl`, …).
   * `keyboardShouldPersistTaps` is `"handled"` unless set here: a button works on
   * the first tap while the keyboard is up, and a tap beside one closes it.
   */
  scrollProps?: Omit<ScrollViewProps, "style" | "contentContainerStyle" | "children">;
  /**
   * The scroll view `scroll` renders, when it is not React Native's
   * `ScrollView`: `KeyboardAwareScrollView` from react-native-keyboard-controller,
   * an `Animated.ScrollView`. It gets the same props a `ScrollView` would.
   * @default ScrollView
   */
  scrollComponent?: React.ComponentType<ScrollViewProps>;
  /**
   * The screen's one horizontal inset, `spacing.screenPadding` (16), plus the
   * left/right safe-area insets when those edges are named. `false` for
   * full-bleed content such as `ItemGroup` rows, which carry their own 16.
   * @default true
   */
  padded?: boolean;
  /** Style of the outer View / ScrollView (defaults to `flex: 1` on the theme background). */
  style?: StyleProp<ViewStyle>;
  /**
   * Content padding and layout. Its `padding*` values are added to the safe-area
   * insets (`paddingBottom: 48` on a 34 pt home indicator gives 82), never
   * replaced by them. On the `View` variant it merges into `style`.
   */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /**
   * Optional backdrop rendered full-bleed behind the screen's content. Defaults
   * to `UIProvider`'s `screenBackdrop`; pass `null` to opt out on a screen.
   */
  backdrop?: React.ReactNode;
  /**
   * How this screen clears an overlaying transparent header supplied via
   * `ScreenChromeContext`. `"auto"` (default) adds the header inset to top
   * padding whenever `"top"` is not in `edges`; pass `"none"` when an inner
   * `FlatList` applies `useScreenChrome().headerInset` on its own content
   * container so rows scroll full-bleed behind the header.
   * @default "auto"
   */
  headerInset?: "auto" | "none";
  children?: React.ReactNode;
  testID?: string;
}

type PaddingKey = "paddingTop" | "paddingBottom" | "paddingLeft" | "paddingRight";

/** The caller's padding on one edge, honouring the `padding` / `paddingVertical` / `paddingHorizontal` shorthands. */
function ownPadding(style: ViewStyle | undefined, key: PaddingKey): number {
  if (!style) return 0;
  const axis = key === "paddingTop" || key === "paddingBottom" ? style.paddingVertical : style.paddingHorizontal;
  const value = style[key] ?? axis ?? style.padding;
  return typeof value === "number" ? value : 0;
}

/**
 * Screen
 *
 * The page container: safe-area insets on the edges the screen owns, the one
 * 16 pt horizontal inset, and the theme background under all of it. Insets
 * come from `useWindowInsets`, so a screen inside a modal or a native sheet
 * still clears the home indicator.
 *
 * @example
 * ```tsx
 * // Under a Stack header, above no tab bar
 * <Screen edges={["bottom"]} scroll contentContainerStyle={{ paddingBottom: spacing.xxl }}>
 *   …
 * </Screen>
 *
 * // Headerless, full-bleed rows
 * <Screen edges={["top", "bottom"]} padded={false}>
 *   <ItemGroup title="Account">…</ItemGroup>
 * </Screen>
 * ```
 */
export function Screen({
  edges,
  scroll = false,
  scrollProps,
  scrollComponent: ScrollComponent = ScrollView,
  padded = true,
  style,
  contentContainerStyle,
  backdrop,
  headerInset = "auto",
  children,
  testID,
}: ScreenProps) {
  const { theme } = useTheme();
  const insets = useWindowInsets();
  const documentScroll = useWebDocumentScrollPage();
  const inheritedBackdrop = useScreenBackdrop();
  const chrome = useScreenChrome();
  const { sheetIsOpen, countSheet } = useSheetHost();
  const handleScroll = useScreenScrollHandler(scrollProps?.onScroll);
  const resolvedBackdrop = backdrop === undefined ? inheritedBackdrop : backdrop;
  const has = (edge: ScreenEdge) => edges.includes(edge);
  const own = StyleSheet.flatten(contentContainerStyle) as ViewStyle | undefined;
  const horizontal = padded ? spacing.screenPadding : 0;

  // An overlaying transparent navigator header provides its full height via
  // `ScreenChromeContext`. On iOS when a ScrollView opts into automatic inset
  // adjustment, UIKit already accounts for `insets.top`, so only the bar height
  // above the safe area is added to paddingTop.
  const effectiveHeaderInset =
    headerInset !== "none" && !has("top") && chrome.headerInset > 0
      ? scroll && Platform.OS === "ios" && scrollProps?.contentInsetAdjustmentBehavior === "automatic"
        ? Math.max(0, chrome.headerInset - insets.top)
        : chrome.headerInset
      : 0;

  // Every edge the caller pads or the screen owns gets one resolved value:
  // the caller's spacing plus the inset. Edges neither side touches stay
  // unset so a caller style can still use shorthands for them.
  const padding: { paddingTop?: number; paddingBottom?: number; paddingLeft?: number; paddingRight?: number } = {};
  const top = ownPadding(own, "paddingTop") + (has("top") ? insets.top : 0) + effectiveHeaderInset;
  const bottom = ownPadding(own, "paddingBottom") + (has("bottom") ? insets.bottom : 0);
  const left = ownPadding(own, "paddingLeft") + horizontal + (has("left") ? insets.left : 0);
  const right = ownPadding(own, "paddingRight") + horizontal + (has("right") ? insets.right : 0);
  if (
    has("top") ||
    effectiveHeaderInset > 0 ||
    own?.paddingTop !== undefined ||
    own?.paddingVertical !== undefined ||
    own?.padding !== undefined
  ) {
    padding.paddingTop = top;
  }
  if (has("bottom") || own?.paddingBottom !== undefined || own?.paddingVertical !== undefined || own?.padding !== undefined) padding.paddingBottom = bottom;
  if (left) padding.paddingLeft = left;
  if (right) padding.paddingRight = right;

  const base: ViewStyle = { flex: 1, backgroundColor: theme.colors.background };

  if (scroll && documentScroll) {
    // The same two boxes a ScrollView renders (frame, content), without the
    // scroll container: the page grows to its content and the document
    // scrolls. The attribute is what the document-scroll stylesheet keys on
    // to put the navigator's screen around this page back in normal flow.
    // The backdrop sits in the full-bleed outer frame so max-width content
    // columns never clip it.
    return (
      <View
        style={[base, style]}
        testID={testID}
        {...({ dataSet: webDocumentScrollPageDataSet } as object)}
      >
        {resolvedBackdrop}
        <View style={[own, padding]}>{children}</View>
      </View>
    );
  }

  if (scroll) {
    const resolvedScrollProps = chrome.onScroll
      ? {
        scrollEventThrottle: 16,
        ...scrollProps,
        onScroll: handleScroll,
      }
      : scrollProps;
    return (
      <ScrollComponent
        style={[base, style]}
        contentContainerStyle={[own, padding]}
        testID={testID}
        // React Native's default, `never`, gives the first tap to the keyboard: a
        // button does nothing until the second. After a sheet closes with one of
        // its fields focused that happens with no keyboard on screen. Under an
        // open sheet the scroll view must not take a touch at all (sheetHost.ts).
        keyboardShouldPersistTaps={sheetIsOpen ? "always" : "handled"}
        {...resolvedScrollProps}
      >
        {resolvedBackdrop}
        <SheetHostContext.Provider value={countSheet}>{children}</SheetHostContext.Provider>
      </ScrollComponent>
    );
  }

  return (
    <View style={[base, own, padding, style]} testID={testID}>
      {resolvedBackdrop}
      {children}
    </View>
  );
}
