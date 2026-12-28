import React, {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  View,
  ViewProps,
  Pressable,
  StyleProp,
  StyleSheet,
  ViewStyle,
  ScrollView,
  ScrollViewProps,
  Platform,
  Animated,
  useWindowDimensions,
} from "react-native";
import { BottomSheet as NativeBottomSheet } from "@expo/ui/community/bottom-sheet";
import { useWindowInsets } from "../hooks/useWindowInsets";
import type { EdgeInsets } from "react-native-safe-area-context";
import { useTheme } from "../hooks/useTheme";
import { useShape } from "../hooks/useShape";
import { spacing } from "../constants/spacing";
import { useScalePress } from "../hooks/useScalePress";
import { TextColorContext, TextClassContext } from "./StyledText.context";
import { Icon } from "./Icon";
import { useAncestorClaimWarning, useKeyboardDismissResponder } from "./keyboardDismiss";
import { warnIfBottomSheetHostDropsResize } from "./bottomSheetHostSupport";
import { awaitDialogClose } from "./bottomSheetDismiss";
import {
  BottomSheetPortalContext,
  useSheetPortalContainer,
} from "./bottomSheetPortal";
import { WebDocumentScrollOff } from "../state/webDocumentScroll";
import { translateText } from "../lib/i18n";
import { useCountOpenSheet } from "../lib/openSheets";
import { useReportUncontrolled } from "../lib/reportUncontrolled";

/**
 * BottomSheet — a sliding bottom sheet with a compound API, backed by the
 * platform's native sheet via `@expo/ui/community/bottom-sheet`:
 *
 *   - iOS:     SwiftUI `.sheet()` with presentation detents
 *   - Android: Material3 `ModalBottomSheet`
 *   - Web:     HTML `<dialog>` (bundled with @expo/ui)
 *
 * The compound surface (Trigger / Content / Handle / Header / Body / Footer /
 * Close), controlled + uncontrolled state, and theming match a hand-rolled
 * sheet, but the platform owns gestures — so there's no PanResponder or
 * snap-physics code to maintain. Keyboard avoidance is the platform's too.
 * iOS (device-verified, iOS 27 / `@expo/ui` 58): UIKit's sheet presentation
 * keeps the hosted RN column above the keyboard by itself — a short sheet is
 * lifted whole, a tall one is shrunk — so the column's bottom edge lands at the
 * keyboard's top and `Footer` / the tail of `Body` stay reachable with only
 * their own home-indicator padding as clearance. The package adds no inset:
 * nothing in JS can measure the column in screen space (`measureInWindow`
 * inside the `layoutRoot` sheet host reports host-relative coordinates), and a
 * window-height estimate would lift a lifted sheet twice. Android: Material3's
 * `ModalBottomSheet` shrinks the sheet with `imePadding()`, `@expo/ui`'s
 * `RNHostView` re-reports its Compose size to the shadow tree, and the
 * `flexGrow: 1, height: 0` column the host wraps our children in follows, so
 * `Footer` and the tail of `Body` stay above the keyboard. That report is
 * delivered reliably only by `expo-modules-core` >= 57.0.4 (expo/expo#47778,
 * fixed by #47810): older cores flushed it from a pre-draw listener on the
 * activity window, which does not draw while the sheet's dialog window animates
 * the IME, so the column kept its detent height until the activity redrew. The
 * package warns once in dev on Android below that floor
 * (`bottomSheetHostSupport.ts`). No JS keyboard signal exists inside the
 * Compose dialog window, and none is needed. Web: none. Never nest a
 * `KeyboardAvoidingView` in a sheet.
 *
 * Platform-owned behaviors (props accepted for ergonomics, but the platform
 * decides):
 *   - `.Handle` replaces the native drag indicator with a pressable equivalent.
 *     Pressing it walks through the configured snap points, reversing direction
 *     at either end. Dragging the sheet continues to use the platform gesture.
 *   - `swipeEnabled` / `avoidKeyboard` / `dismissKeyboardOnDrag` are accepted
 *     for call-site ergonomics but have no effect — the platform handles them.
 *   - Sheet *chrome* (corner radius, system background, safe area) is the
 *     platform's on native; theming reaches the content + background color.
 *   - On Android only two snap states exist (partial / expanded); extra snap
 *     points map to the nearest of those two.
 *   - `Body` sets `keyboardShouldPersistTaps="always"` on its ScrollView so RN's
 *     own tap-dismissal never claims the first tap on a chip, button or field
 *     while a sheet field is focused; the `Content` boundary owns tap-away
 *     dismissal instead. That covers ScrollViews *inside* the sheet only. The
 *     sheet's content is drawn in another native window but stays in the
 *     screen's React tree, and RN's responder negotiation walks that tree, so a
 *     ScrollView *around* the `BottomSheet` with the default
 *     `keyboardShouldPersistTaps="never"` claims a tap on any sheet control
 *     (`Footer` included) in the capture phase once a field is focused and
 *     blurs the field on release: the keyboard closes and the control never
 *     fires (Pixel_10 / API 36: 0 of 3 taps inside a default ScrollView, 3 of 3
 *     inside `always` or a plain View). Nothing inside the tree can preempt a
 *     capture-phase claim, so `Content` warns once in dev on Android when it
 *     observes one (`useAncestorClaimWarning`); the remedy is
 *     `keyboardShouldPersistTaps="always"` on scroll views that contain a sheet,
 *     or `DismissKeyboard`, which already sets it. `"handled"` lets the control
 *     fire but loses the first tap after a Back swipe hid the keyboard (see
 *     `lib/openSheets.ts`); `Screen` sees to both itself.
 *
 * Dismiss completion: `onDismissed` (root prop) fires once per close after the
 * sheet is fully gone, so the next modal (an RN `Modal`-backed `Dialog`, a
 * native stack modal) can be presented from it without UIKit rejecting the
 * presentation while the sheet is still animating out. iOS: `@expo/ui` raises
 * its close callback from the native `onDismiss` event of SwiftUI
 * `.sheet(isPresented:onDismiss:)`, which runs after the dismissal transition.
 * Android: `@expo/ui` raises it after Material's hide animation for a swipe /
 * back / scrim dismissal, and with the removal of the Compose sheet for a
 * prop-driven close (which has no exit animation). Web: `@expo/ui` raises it
 * before its exit animation, so the package waits for the HTML `<dialog>`'s
 * `close` event instead (`bottomSheetDismiss.ts`).
 *
 * Scrollable bodies: the native sheet doesn't bound the hosted RN content to
 * the detent height, so a tall `Body` overflows and clips its footer/tail. When
 * `Body` detects overflow, `Content` caps the column to the detent height so the
 * `ScrollView` actually scrolls to the bottom. Swipe-to-dismiss still works (the
 * native sheet coordinates the pan: a pull at the top of the scroll view
 * dismisses, elsewhere it scrolls). A close affordance is also surfaced for
 * scrollable sheets so there's a one-tap close: the `Header` renders a trailing
 * X, or — if there's no `Header` — `Content` floats one in the top-right corner.
 * No extra props required.
 *
 * @example
 * ```tsx
 * <BottomSheet open={open} onOpenChange={setOpen} snapPoints={["50%"]}>
 *   <BottomSheet.Trigger asChild>
 *     <Button text="Open" />
 *   </BottomSheet.Trigger>
 *   <BottomSheet.Content>
 *     <BottomSheet.Header>
 *       <SansSerifBoldText>Title</SansSerifBoldText>
 *     </BottomSheet.Header>
 *     <BottomSheet.Body>
 *       <SansSerifText>Content</SansSerifText>
 *     </BottomSheet.Body>
 *     <BottomSheet.Footer>
 *       <Button text="Action" />
 *     </BottomSheet.Footer>
 *   </BottomSheet.Content>
 * </BottomSheet>
 * ```
 */

// ============================================================================
// Types
// ============================================================================

type SnapPoint = number | `${number}%`;

const DEFAULT_SNAP_POINTS: SnapPoint[] = ["50%"];

/**
 * UIKit keeps a `.large` sheet's top edge 10 pt below the top safe-area inset;
 * SwiftUI's `.fraction()` detents are fractions of the height that remains.
 */
const IOS_SHEET_TOP_GAP = 10;

/**
 * `@expo/ui` pads the hosted RN column 16 pt below the native drag indicator
 * (`paddingTop: 16` in its iOS `BottomSheet` when `handleComponent !== null`).
 */
const IOS_HOST_HANDLE_PADDING = 16;

interface BottomSheetContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toggle: () => void;
  snapPoints: SnapPoint[];
  snapIndex: number;
  setSnapIndex: (index: number) => void;
  cycleSnapPoint: () => void;
  closeOnBackdropPress: boolean;
  /** The root's `closeLabel`: the caller's name for the sheet's own close button. */
  closeLabel: string | undefined;
  /**
   * True when a `Body`'s content overflows its viewport (is genuinely
   * scrollable). Drives two things: `Content` caps the column to the detent
   * height so the `ScrollView` can reach its bottom, and a close affordance is
   * surfaced (a `Header` X, or floating if there's no `Header`) so a long sheet
   * always has a one-tap close. Set by `Body`.
   */
  scrollable: boolean;
  setScrollable: (scrollable: boolean) => void;
  /** Whether a `Header` is mounted, so `Content` knows to render a fallback close. */
  hasHeader: boolean;
  setHasHeader: (present: boolean) => void;
  /** Whether a `Footer` is mounted, so `Body` can own the bottom safe-area inset when it isn't. */
  hasFooter: boolean;
  setHasFooter: (present: boolean) => void;
  /** Called by `Content` once the native sheet has fully dismissed; invokes the root's `onDismissed`. */
  notifyDismissed: () => void;
}

interface BottomSheetProps {
  /** Controlled open state. Omit to use uncontrolled mode with `defaultOpen`. */
  open?: boolean;
  /** Callback when open state changes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Called once per close, after the sheet has fully dismissed on every
   * platform. Present the next modal (a `Dialog`, a native stack modal) from
   * here rather than from `onOpenChange(false)` or a timer: on iOS the
   * `UISheetPresentationController` is still dismissing when `onOpenChange`
   * fires, and a `Modal` presented then is rejected ("already presenting")
   * without retry. Detection — iOS: `@expo/ui`'s native `onDismiss` event
   * (SwiftUI `.sheet(onDismiss:)`, after the transition). Android: `@expo/ui`'s
   * close callback (after Material's hide animation for swipe / back / scrim; a
   * prop-driven close removes the Compose sheet with no exit animation). Web:
   * the HTML `<dialog>`'s `close` event, which `@expo/ui` raises when its exit
   * animation ends.
   */
  onDismissed?: () => void;
  /** Initial open state for uncontrolled mode. Default: false. */
  defaultOpen?: boolean;
  /** Snap point heights (px or percentage strings). Default: ["50%"]. */
  snapPoints?: SnapPoint[];
  /**
   * Whether swiping/pulling down (or tapping the backdrop) dismisses the sheet.
   * Maps to the native sheet's `enablePanDownToClose` (iOS
   * `interactiveDismissDisabled`). Default: true.
   *
   * Works with scrollable bodies — the native sheet coordinates the pan (pull at
   * the top of the scroll view dismisses, elsewhere it scrolls). Set to `false`
   * to disable dismiss entirely; the sheet then surfaces an explicit close
   * affordance automatically (a `Header` X, or a floating X if there's no
   * `Header`). Scrollable sheets also get that close affordance regardless, so
   * there's always a one-tap close.
   */
  closeOnBackdropPress?: boolean;
  /**
   * Accessible name for the close button the sheet adds itself (the X in the
   * `Header`, or floating when there is none), shown when the body scrolls or
   * `closeOnBackdropPress` is `false`. `BottomSheet.Close` takes its own
   * `accessibilityLabel`.
   * @default translateText("sheet.close", "Close")
   */
  closeLabel?: string;
  children: React.ReactNode;
}

interface BottomSheetTriggerProps {
  asChild?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

interface BottomSheetContentProps extends ViewProps {
  /** Accepted for call-site ergonomics; ignored (platform owns gestures). */
  swipeEnabled?: boolean;
  /**
   * Accepted for call-site ergonomics; ignored (platform owns keyboard
   * avoidance). iOS: UIKit's sheet presentation lifts or shrinks the hosted
   * content so its bottom edge sits at the keyboard's top (device-verified).
   * Android: Material3's `ModalBottomSheet`. Web: none. `false` has no effect;
   * do not wrap sheet content in another `KeyboardAvoidingView`.
   */
  avoidKeyboard?: boolean;
  /** Accepted for call-site ergonomics; ignored (platform owns keyboard). */
  dismissKeyboardOnDrag?: boolean;
  /**
   * Style for the native sheet surface: the web `<dialog>` panel, Android
   * `containerColor`, iOS `presentationBackground`. Merged over the themed card
   * default. This is the sheet's only background: the RN content column paints
   * no fill of its own, so a translucent color here reads as one layer from the
   * grabber down, and `{ backgroundColor: "transparent" }` lets custom chrome
   * (e.g. a glass backdrop) show through with nothing to clear via `style`.
   */
  backgroundStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

interface BottomSheetHeaderProps extends ViewProps {
  children: React.ReactNode;
}

interface BottomSheetBodyProps extends ScrollViewProps {
  children: React.ReactNode;
}

interface BottomSheetFooterProps extends ViewProps {
  children: React.ReactNode;
}

interface BottomSheetHandleProps {
  style?: StyleProp<ViewStyle>;
  /** Accessible name for the handle. @default translateText("sheet.changeHeight", "Change sheet height") */
  accessibilityLabel?: string;
  /** Accessible hint for the handle. @default translateText("sheet.changeHeightHint", "Moves the sheet to the next snap point") */
  accessibilityHint?: string;
}

interface BottomSheetCloseProps {
  asChild?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Accessible name for the close control. @default translateText("sheet.close", "Close") */
  accessibilityLabel?: string;
}

type SnapDirection = -1 | 1;

interface BottomSheetRootState {
  internalOpen: boolean;
  scrollable: boolean;
  hasHeader: boolean;
  hasFooter: boolean;
  snapIndex: number;
  snapDirection: SnapDirection;
}

type BottomSheetRootAction =
  | { type: "setInternalOpen"; open: boolean; maxSnapIndex: number }
  | { type: "setScrollable"; scrollable: boolean }
  | { type: "setHasHeader"; present: boolean }
  | { type: "setHasFooter"; present: boolean }
  | { type: "setSnapIndex"; index: number; maxSnapIndex: number }
  | { type: "cycleSnapPoint"; maxSnapIndex: number; android: boolean };

function clampSnapIndex(index: number, maxSnapIndex: number) {
  return Math.min(Math.max(index, 0), maxSnapIndex);
}

function createInitialRootState(defaultOpen: boolean, maxSnapIndex: number): BottomSheetRootState {
  return {
    internalOpen: defaultOpen,
    scrollable: false,
    hasHeader: false,
    hasFooter: false,
    snapIndex: maxSnapIndex,
    snapDirection: -1,
  };
}

function bottomSheetRootReducer(
  state: BottomSheetRootState,
  action: BottomSheetRootAction
): BottomSheetRootState {
  switch (action.type) {
    case "setInternalOpen": {
      const snapIndex = action.open ? state.snapIndex : action.maxSnapIndex;
      const snapDirection = action.open ? state.snapDirection : -1;

      if (
        state.internalOpen === action.open &&
        state.snapIndex === snapIndex &&
        state.snapDirection === snapDirection
      ) {
        return state;
      }

      return {
        ...state,
        internalOpen: action.open,
        snapIndex,
        snapDirection,
      };
    }
    case "setScrollable":
      if (state.scrollable === action.scrollable) return state;
      return { ...state, scrollable: action.scrollable };
    case "setHasHeader":
      if (state.hasHeader === action.present) return state;
      return { ...state, hasHeader: action.present };
    case "setHasFooter":
      if (state.hasFooter === action.present) return state;
      return { ...state, hasFooter: action.present };
    case "setSnapIndex": {
      const snapIndex = clampSnapIndex(action.index, action.maxSnapIndex);
      const snapDirection =
        snapIndex === 0 ? 1 : snapIndex === action.maxSnapIndex ? -1 : state.snapDirection;

      if (state.snapIndex === snapIndex && state.snapDirection === snapDirection) return state;

      return {
        ...state,
        snapIndex,
        snapDirection,
      };
    }
    case "cycleSnapPoint": {
      if (action.maxSnapIndex === 0) return state;

      if (action.android) {
        const snapIndex = state.snapIndex === action.maxSnapIndex ? 0 : action.maxSnapIndex;
        return { ...state, snapIndex, snapDirection: snapIndex === 0 ? 1 : -1 };
      }

      let snapDirection = state.snapDirection;
      if (state.snapIndex <= 0) snapDirection = 1;
      if (state.snapIndex >= action.maxSnapIndex) snapDirection = -1;

      return {
        ...state,
        snapIndex: state.snapIndex + snapDirection,
        snapDirection,
      };
    }
  }
}

// ============================================================================
// Context
// ============================================================================

/**
 * Dev warning (Android) when an ancestor claimed a tap inside the sheet before
 * the sheet was asked, while a package field held focus. See the header and
 * `useAncestorClaimWarning`.
 */
export const bottomSheetAncestorClaimWarning =
  "@mrmeg/expo-ui BottomSheet: an ancestor claimed a tap inside the sheet before the sheet " +
  "was asked, while a sheet field was focused, so the tapped control did not fire and the " +
  "keyboard was dismissed instead. That is usually a ScrollView around the BottomSheet on React " +
  'Native\'s default keyboardShouldPersistTaps="never" (sheet content stays in the screen\'s ' +
  "React tree even though it is drawn in another window). Set " +
  'keyboardShouldPersistTaps="always" on scroll views that contain the BottomSheet, use ' +
  "Screen scroll, or wrap the screen in DismissKeyboard.";

const BottomSheetContext = createContext<BottomSheetContextValue | null>(null);

function useBottomSheetContext() {
  const context = use(BottomSheetContext);
  if (!context) {
    throw new Error("BottomSheet components must be used within a BottomSheet");
  }
  return context;
}

/**
 * Safe-area insets for content *inside* the sheet. The native sheet (SwiftUI
 * `.sheet()` / Material `ModalBottomSheet`) is presented outside the React
 * tree's `SafeAreaProvider`, and inside a tab screen the provider context even
 * carries the tab bar (83 pt on an iPhone with a home indicator), so the raw
 * context is the wrong number here. `useWindowInsets` gives the window's
 * insets; `top` sizes the iOS detent cap below. Both native hosts already lay
 * the column out inside the safe area — SwiftUI keeps `RNHostView` 34 pt above
 * the home indicator, and Material3's `ModalBottomSheet` applies the system
 * bars as `contentWindowInsets`, so on an edge-to-edge Pixel the hosted column
 * ends exactly at the navigation bar's top — so `bottom` is 0 on iOS and
 * Android: padding it again pushed the footer up by the inset (measured 64 dp
 * under Save instead of 40 on a Pixel 6a) and squeezed the body. Web is the
 * kit's own overlay inside the React tree and keeps the window's bottom inset.
 */
function useSheetInsets(): EdgeInsets {
  const insets = useWindowInsets();
  return Platform.OS === "web" ? insets : { ...insets, bottom: 0 };
}

/**
 * Interactive (pull-down / backdrop) dismiss is off only when the consumer
 * explicitly turned it off (`closeOnBackdropPress={false}`). Scrollable bodies
 * keep swipe-to-dismiss: the native sheet coordinates the gesture itself (a pull
 * at the top of the scroll view dismisses; elsewhere it scrolls), so there's no
 * conflict to work around once the content column is height-bounded.
 */
function useDismissDisabled() {
  const { closeOnBackdropPress } = useBottomSheetContext();
  return !closeOnBackdropPress;
}

/**
 * Whether to surface an explicit close affordance (the auto X). True when:
 *   - swipe/backdrop dismiss is off (otherwise there'd be no way to close), or
 *   - the body scrolls — so a long sheet always has a one-tap close without
 *     hunting for a footer button or pulling the sheet down.
 */
function useShowClose() {
  const { scrollable } = useBottomSheetContext();
  return useDismissDisabled() || scrollable;
}

// ============================================================================
// Auto close button — shown when interactive dismiss is off
// ============================================================================

function SheetCloseButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const { onOpenChange, closeLabel } = useBottomSheetContext();
  const { theme } = useTheme();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    scaleTo: 0.96,
    reducedMotionOpacity: true,
  });

  return (
    <Animated.View style={[style, scaleStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closeLabel ?? translateText("sheet.close", "Close") ?? "Close"}
        onPress={() => onOpenChange(false)}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        // 32 + 8 × 2 = 48: the touch target on iOS and Android.
        hitSlop={spacing.sm}
        style={[
          {
            width: spacing.xl,
            height: spacing.xl,
            borderRadius: spacing.radiusFull,
            alignItems: "center",
            justifyContent: "center",
            // Higher-contrast than `muted`: a solid `secondary` fill with a
            // bordered edge so the control reads clearly against the card, and a
            // full-strength `foreground` glyph instead of the faint muted one.
            backgroundColor: theme.colors.secondary,
            borderWidth: 1,
            borderColor: theme.colors.border,
          },
          Platform.OS === "web" && { cursor: "pointer" as any },
        ]}
      >
        <Icon name="x" size={22} color="text" />
      </Pressable>
    </Animated.View>
  );
}

// ============================================================================
// Root
// ============================================================================

function BottomSheetRoot({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  onDismissed,
  defaultOpen = false,
  snapPoints = DEFAULT_SNAP_POINTS,
  closeOnBackdropPress = true,
  closeLabel,
  children,
}: BottomSheetProps) {
  const maxSnapIndex = Math.max(snapPoints.length - 1, 0);
  const [state, dispatch] = useReducer(
    bottomSheetRootReducer,
    undefined,
    () => createInitialRootState(defaultOpen, maxSnapIndex)
  );

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : state.internalOpen;
  useReportUncontrolled(state.internalOpen, isControlled, controlledOnOpenChange);
  useCountOpenSheet(open);
  const snapIndex = clampSnapIndex(state.snapIndex, maxSnapIndex);

  const setSnapIndex = useCallback(
    (index: number) => {
      dispatch({ type: "setSnapIndex", index, maxSnapIndex });
    },
    [maxSnapIndex]
  );

  const cycleSnapPoint = useCallback(() => {
    dispatch({
      type: "cycleSnapPoint",
      maxSnapIndex,
      android: Platform.OS === "android",
    });
  }, [maxSnapIndex]);

  const onOpenChange = useCallback((newOpen: boolean) => {
    if (isControlled) {
      controlledOnOpenChange?.(newOpen);
    } else {
      dispatch({ type: "setInternalOpen", open: newOpen, maxSnapIndex });
    }
  }, [controlledOnOpenChange, isControlled, maxSnapIndex]);

  const toggle = useCallback(() => onOpenChange(!open), [onOpenChange, open]);

  // Latest callback without re-creating the context value on every render.
  // Synced after each commit (the sheet reports its dismissal from a native
  // or DOM event, never during render) instead of written during render.
  const onDismissedRef = useRef(onDismissed);
  useLayoutEffect(() => {
    onDismissedRef.current = onDismissed;
  });
  const notifyDismissed = useCallback(() => {
    onDismissedRef.current?.();
  }, []);

  const setScrollable = useCallback((scrollable: boolean) => {
    dispatch({ type: "setScrollable", scrollable });
  }, []);

  const setHasHeader = useCallback((present: boolean) => {
    dispatch({ type: "setHasHeader", present });
  }, []);

  const setHasFooter = useCallback((present: boolean) => {
    dispatch({ type: "setHasFooter", present });
  }, []);

  const contextValue = useMemo<BottomSheetContextValue>(
    () => ({
      open,
      onOpenChange,
      toggle,
      snapPoints,
      snapIndex,
      setSnapIndex,
      cycleSnapPoint,
      closeOnBackdropPress,
      closeLabel,
      scrollable: state.scrollable,
      setScrollable,
      hasHeader: state.hasHeader,
      setHasHeader,
      hasFooter: state.hasFooter,
      setHasFooter,
      notifyDismissed,
    }),
    [
      open,
      onOpenChange,
      toggle,
      snapPoints,
      snapIndex,
      setSnapIndex,
      cycleSnapPoint,
      closeOnBackdropPress,
      closeLabel,
      state.scrollable,
      setScrollable,
      state.hasHeader,
      setHasHeader,
      state.hasFooter,
      setHasFooter,
      notifyDismissed,
    ]
  );

  return (
    <BottomSheetContext.Provider value={contextValue}>
      {children}
    </BottomSheetContext.Provider>
  );
}

// ============================================================================
// Trigger
// ============================================================================

function BottomSheetTrigger({ asChild, children, style: styleOverride }: BottomSheetTriggerProps) {
  const { toggle } = useBottomSheetContext();

  const handlePress = () => toggle();

  if (asChild && React.isValidElement(children)) {
    return React.cloneElement(children as React.ReactElement<any>, {
      onPress: handlePress,
      style: [
        (children as React.ReactElement<any>).props.style,
        Platform.OS === "web" && { cursor: "pointer" as any },
        styleOverride,
      ],
    });
  }

  return (
    <Pressable
      onPress={handlePress}
      style={[Platform.OS === "web" && { cursor: "pointer" as any }, styleOverride]}
    >
      {children}
    </Pressable>
  );
}

// ============================================================================
// Content — renders the native sheet, wraps children in themed flex column
// ============================================================================

function BottomSheetContent({
  // Accepted-but-ignored ergonomics props (platform owns these behaviors):
  swipeEnabled: _swipeEnabled,
  avoidKeyboard: _avoidKeyboard,
  dismissKeyboardOnDrag: _dismissKeyboardOnDrag,
  backgroundStyle: backgroundStyleOverride,
  style: styleOverride,
  testID,
  children,
}: BottomSheetContentProps) {
  const { open, onOpenChange, snapPoints, snapIndex, setSnapIndex, hasHeader, notifyDismissed } =
    useBottomSheetContext();
  const { theme } = useTheme();
  const sheetShape = useShape("sheet");
  const dismissDisabled = useDismissDisabled();
  const showClose = useShowClose();
  const { height: winH } = useWindowDimensions();
  // Window insets (not the provider context, which reads zero inside the
  // native sheet's window): the top inset sizes the iOS detent cap below.
  const insets = useSheetInsets();

  // Tap-away keyboard dismissal inside the sheet. The native sheet (SwiftUI
  // `.sheet()` / Material `ModalBottomSheet`) hosts its RN children in a separate
  // native window via @expo/ui's `RNHostView`, OUTSIDE the app's
  // `KeyboardProvider` / `DismissKeyboard`, so an app-level boundary never sees
  // these touches and the sheet mounts its own on the content column. It is the
  // same boundary `DismissKeyboard` uses: presence comes from the
  // `keyboardFocusRegistry` (keyboard-controller's `useKeyboardState` watches
  // the main window and does not observe a keyboard raised in here), the
  // boundary never claims the touch — buttons, tabs and other fields win the
  // responder negotiation and fire on the first tap — and an unclaimed
  // dead-space tap dismisses on release only, through the registered field's
  // own window-independent blur handle.
  const dismissResponderProps = useKeyboardDismissResponder();
  // Android, dev, once per session: name an ancestor ScrollView that claimed a
  // tap inside the sheet in the capture phase (nothing in here can preempt it).
  const columnResponderProps = useAncestorClaimWarning(
    dismissResponderProps,
    bottomSheetAncestorClaimWarning
  );

  // Android only, dev only, once per session: name the host floor the column's
  // keyboard avoidance depends on when the app was built against an
  // `expo-modules-core` that drops `RNHostView`'s size update (see the header).
  useEffect(() => {
    warnIfBottomSheetHostDropsResize();
  }, []);

  // Boolean open → native imperative index. The root resets snapIndex to the
  // highest point while closed; -1 keeps the native sheet closed.
  const index = open ? snapIndex : -1;

  // iOS: the RN-in-SwiftUI host does NOT clamp our RN column to the sheet's
  // detent height — it lays the column out at its full intrinsic content height,
  // SwiftUI then clips it at the sheet edge (footer/tail fall off-screen), and
  // `flex:1` never gets a definite parent height so the ScrollView can't bound
  // and scroll. Cap the column to the expanded detent height (highest snap
  // point) so `flex:1` resolves and the Body becomes scrollable. Web's dialog
  // sizes the panel itself from the snap point, so the cap is inert there.
  // Android: the Compose host wraps children in a `flexGrow: 1, height: 0` view
  // that fills `RNHostView`'s measured height, so `flex:1` already resolves,
  // and Material's `ModalBottomSheet` ignores percentage snap points
  // (partial / expanded only) — a window-percentage cap would leave the Body
  // short of the rendered sheet with a blank strip below it. Android therefore
  // keeps `flex:1` alone (see the content column style). The same measured
  // height is how the column follows the keyboard: Material shrinks the sheet
  // with `imePadding()` and `RNHostView` re-reports its Compose size to the
  // shadow tree, which needs `expo-modules-core` >= 57.0.4 to always land
  // (expo/expo#47778) — see `warnIfBottomSheetHostDropsResize` above.
  //
  // The cap has to be the height SwiftUI really gives the sheet, not a share
  // of the window. `@expo/ui` maps "50%" to `.fraction(0.5)`, a fraction of
  // the *maximum* sheet height — the window minus the top safe-area inset
  // minus UIKit's 10 pt gap above a `.large` sheet — and a numeric snap to
  // `.height(n)`, clamped to that maximum. `@expo/ui` then pads the hosted
  // column 16 pt below the native grabber whenever that grabber is shown. A
  // cap of `fraction × window height` overshot by `fraction × (inset + 10) +
  // 16` ≈ 52 pt on a Dynamic Island phone at 50 %, so the sheet clipped its
  // last row on every such device.
  const hasInteractiveHandle = containsHandle(children);
  const expandedSnap = snapPoints[snapPoints.length - 1];
  const availableSheetHeight = winH - insets.top - IOS_SHEET_TOP_GAP;
  const sheetHeight =
    typeof expandedSnap === "number"
      ? Math.min(expandedSnap, availableSheetHeight)
      : (parseFloat(expandedSnap) / 100) * availableSheetHeight;
  const detentHeight = sheetHeight - (hasInteractiveHandle ? 0 : IOS_HOST_HANDLE_PADDING);

  // When there's no Header to host the X (so a close affordance is wanted —
  // dismiss is off, or the body scrolls), float one over the top-right corner.
  // A Header, when present, renders its own (see BottomSheetHeader).
  const showFloatingClose = showClose && !hasHeader;

  const handleChange = (newIndex: number) => {
    // Native fires onChange(-1) on dismiss (swipe / backdrop / back button).
    // The same close also reaches `handleNativeClose`, which owns `onDismissed`.
    if (newIndex < 0) {
      if (open) onOpenChange(false);
      return;
    }

    setSnapIndex(newIndex);
  };

  // `onDismissed`: once per close. `@expo/ui` fires `onClose` once per close
  // itself (post-dismissal on iOS and Android, see the header); the guard here
  // is defensive and is re-armed when the sheet opens again. On web the close
  // callback precedes the exit animation, so completion is the enclosing
  // `<dialog>`'s `close` event, found from the content column's DOM node.
  const columnRef = useRef<React.ComponentRef<typeof View>>(null);
  const [columnNode, setColumnNode] = useState<unknown>(null);
  const setColumnRef = useCallback((node: React.ComponentRef<typeof View> | null) => {
    columnRef.current = node;
    if (Platform.OS === "web") {
      setColumnNode(node);
    }
  }, []);
  // Web: `@expo/ui`'s sheet is an HTML `<dialog>`. Overlays and toasts opened
  // from inside portal into an empty sibling of the sheet panel inside that
  // `<dialog>`, so they paint above the sheet and stay interactive on both
  // modal (`showModal()`) and non-modal (`inert`) versions without inheriting
  // panel transforms or drag listeners.
  const sheetPortalContainer = useSheetPortalContainer(Platform.OS === "web" && open, columnNode);

  const dismissedRef = useRef(false);
  const cancelDismissWaitRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (open) dismissedRef.current = false;
  }, [open]);
  useEffect(
    () => () => {
      cancelDismissWaitRef.current?.();
      cancelDismissWaitRef.current = null;
    },
    []
  );

  const handleNativeClose = () => {
    if (open) onOpenChange(false);
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    if (Platform.OS !== "web") {
      notifyDismissed();
      return;
    }
    cancelDismissWaitRef.current?.();
    cancelDismissWaitRef.current = awaitDialogClose(columnRef.current, () => {
      cancelDismissWaitRef.current = null;
      notifyDismissed();
    });
  };

  return (
    <NativeBottomSheet
      index={index}
      snapPoints={snapPoints as (string | number)[]}
      // The native indicator lives outside the hosted RN tree and cannot
      // receive JS presses. Hide it only when the compound Handle supplies the
      // interactive replacement; sheets without Handle retain native chrome.
      handleComponent={hasInteractiveHandle ? null : undefined}
      enablePanDownToClose={!dismissDisabled}
      onChange={handleChange}
      onClose={handleNativeClose}
      // Themes the scrim/background on web (`<dialog>`), Android (containerColor),
      // and iOS (presentationBackground). Flattened so native readers that
      // expect a plain object (not a style array) keep working.
      backgroundStyle={StyleSheet.flatten([
        { backgroundColor: theme.colors.card },
        // Host-app `setShape({ sheet })`: the top corners, where the platform
        // lets the sheet draw them (web's drawer, Android). iOS system sheets
        // keep the system corner radius.
        sheetShape?.borderRadius !== undefined && {
          borderTopLeftRadius: sheetShape.borderRadius,
          borderTopRightRadius: sheetShape.borderRadius,
        },
        backgroundStyleOverride,
      ])}
    >
      <TextColorContext.Provider value={theme.colors.foreground}>
        <TextClassContext.Provider value="">
          <View
            ref={setColumnRef}
            testID={testID}
            style={[
              // No fill of its own: the native surface (`backgroundStyle`) is
              // the sheet's only background. On iOS the hosted column starts
              // 16 pt below the sheet's top edge when the native grabber is
              // shown, so a second, column-level fill made a translucent card
              // read as two layers below that line and one above it — a
              // differently colored strip behind the grabber.
              { flex: 1 },
              Platform.OS !== "android" && { maxHeight: detentHeight },
              styleOverride,
            ]}
            {...columnResponderProps}
          >
            {Platform.OS === "web" ? (
              <BottomSheetPortalContext.Provider value={sheetPortalContainer}>
                <WebDocumentScrollOff>{children}</WebDocumentScrollOff>
              </BottomSheetPortalContext.Provider>
            ) : (
              <WebDocumentScrollOff>{children}</WebDocumentScrollOff>
            )}
            {showFloatingClose && (
              <SheetCloseButton
                style={{
                  // The sheet card sits below the status bar, so no top inset
                  // is needed — just clear the sheet's own top edge / handle.
                  position: "absolute",
                  top: spacing.md,
                  right: spacing.md,
                }}
              />
            )}
          </View>
        </TextClassContext.Provider>
      </TextColorContext.Provider>
    </NativeBottomSheet>
  );
}

// ============================================================================
// Handle — pressable snap-point control; native drag gestures remain active
// ============================================================================

/** Walk a React children tree looking for a `BottomSheet.Handle` element. */
function containsHandle(node: React.ReactNode): boolean {
  return React.Children.toArray(node).some((child) => {
    if (!React.isValidElement(child)) return false;
    if (child.type === BottomSheetHandle) return true;
    return containsHandle((child.props as { children?: React.ReactNode }).children);
  });
}

function BottomSheetHandle({ style, accessibilityLabel, accessibilityHint }: BottomSheetHandleProps) {
  const { cycleSnapPoint, snapPoints } = useBottomSheetContext();
  const { theme } = useTheme();
  const disabled = snapPoints.length < 2;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? translateText("sheet.changeHeight", "Change sheet height") ?? "Change sheet height"
      }
      accessibilityHint={
        accessibilityHint ??
        translateText("sheet.changeHeightHint", "Moves the sheet to the next snap point") ??
        "Moves the sheet to the next snap point"
      }
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={cycleSnapPoint}
      style={({ pressed }) => [
        {
          minHeight: spacing.touchTarget,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.65 : 1,
        },
        Platform.OS === "web" && !disabled && { cursor: "pointer" as any },
        style,
      ]}
    >
      <View
        style={{
          width: spacing.xl,
          height: spacing.xs,
          borderRadius: spacing.radiusFull,
          backgroundColor: theme.colors.mutedForeground,
        }}
      />
    </Pressable>
  );
}

// ============================================================================
// Header
// ============================================================================

/** Walk a React children tree looking for a `BottomSheet.Close` element. */
function containsClose(node: React.ReactNode): boolean {
  return React.Children.toArray(node).some((child) => {
    if (!React.isValidElement(child)) return false;
    if (child.type === BottomSheetClose) return true;
    return containsClose((child.props as { children?: React.ReactNode }).children);
  });
}

function BottomSheetHeader({ children, style, ...props }: BottomSheetHeaderProps) {
  const { theme } = useTheme();
  const { setHasHeader } = useBottomSheetContext();
  const showClose = useShowClose();

  // Tell Content a Header exists so it doesn't also float a close button.
  useEffect(() => {
    setHasHeader(true);
    return () => setHasHeader(false);
  }, [setHasHeader]);

  // Auto X is a fallback: render it when a close affordance is wanted (dismiss
  // off, or scrollable body) AND the consumer didn't already provide their own
  // Close inside the header (avoids a double X).
  const showAutoClose = showClose && !containsClose(children);

  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        },
        style,
      ]}
      {...props}
    >
      {/* Header content takes the remaining width; the auto X sits at the
          trailing edge so a scrollable (or non-dismissable) sheet always has a
          one-tap close without hunting for a footer button. */}
      <View style={{ flex: 1 }}>{children}</View>
      {showAutoClose && <SheetCloseButton />}
    </View>
  );
}

// ============================================================================
// Body
// ============================================================================

function BottomSheetBody({
  children,
  style,
  contentContainerStyle,
  onContentSizeChange,
  onLayout,
  ...props
}: BottomSheetBodyProps) {
  const { setScrollable, hasFooter } = useBottomSheetContext();
  const insets = useSheetInsets();

  // Track viewport vs content height to know whether the body actually
  // overflows. Only a genuinely-scrolling body needs the detent height cap and
  // the auto close X; short bodies size naturally and skip both.
  const viewportH = useRef(0);
  const contentH = useRef(0);

  const evaluate = useCallback(() => {
    const overflowing = contentH.current > viewportH.current + 1;
    setScrollable(overflowing);
  }, [setScrollable]);

  // Reset the shared flag on unmount so a reused root doesn't stay "scrollable".
  useEffect(() => () => setScrollable(false), [setScrollable]);

  return (
    <ScrollView
      style={[{ flex: 1 }, style]}
      contentContainerStyle={[
        {
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          // When no Footer owns the bottom inset, the body must clear the home
          // indicator so the last item is reachable.
          paddingBottom: spacing.md + (hasFooter ? 0 : insets.bottom),
        },
        contentContainerStyle,
      ]}
      // The `Content` column's keyboard-dismiss boundary owns tap-away
      // dismissal (see DismissKeyboard). RN's default `never` claims the first
      // tap on any non-input child while a registered field is focused and
      // blurs it on release; `handled` can still blur independently after a
      // non-scrolling drag. `always` leaves every tap to its target and lets
      // dead-space taps bubble to the boundary. Placed before `{...props}` so an
      // explicit consumer value still wins.
      keyboardShouldPersistTaps="always"
      showsVerticalScrollIndicator={false}
      onLayout={(e) => {
        viewportH.current = e.nativeEvent.layout.height;
        evaluate();
        onLayout?.(e);
      }}
      onContentSizeChange={(w, h) => {
        contentH.current = h;
        evaluate();
        onContentSizeChange?.(w, h);
      }}
      {...props}
    >
      {children}
    </ScrollView>
  );
}

// ============================================================================
// Footer
// ============================================================================

function BottomSheetFooter({ children, style, ...props }: BottomSheetFooterProps) {
  const { theme } = useTheme();
  const insets = useSheetInsets();
  const { setHasFooter } = useBottomSheetContext();

  // Tell Body a Footer owns the bottom safe-area inset, so Body doesn't add it too.
  useEffect(() => {
    setHasFooter(true);
    return () => setHasFooter(false);
  }, [setHasFooter]);

  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: spacing.md + insets.bottom,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

// ============================================================================
// Close
// ============================================================================

function BottomSheetClose({
  asChild,
  children,
  style: styleOverride,
  accessibilityLabel,
}: BottomSheetCloseProps) {
  const { onOpenChange } = useBottomSheetContext();

  const handlePress = () => onOpenChange(false);

  const defaultCloseLabel = translateText("sheet.close", "Close") ?? "Close";

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    const childProps = child.props as Record<string, unknown>;
    const hasRole = childProps.accessibilityRole != null || childProps.role != null;
    const hasExplicitLabel =
      childProps.accessibilityLabel != null ||
      childProps["aria-label"] != null ||
      childProps.accessibilityLabelledBy != null ||
      childProps["aria-labelledby"] != null;
    // Kit buttons named via `text` or `tx` already carry an accessible name from
    // their visible label; only override that when `BottomSheet.Close` itself
    // was given an explicit `accessibilityLabel`.
    const hasTextProp = Boolean(childProps.text) || Boolean(childProps.tx);
    const resolvedLabel = hasExplicitLabel
      ? undefined
      : accessibilityLabel ?? (hasTextProp ? undefined : defaultCloseLabel);

    return React.cloneElement(child, {
      onPress: handlePress,
      ...(!hasRole && { accessibilityRole: "button" }),
      ...(resolvedLabel !== undefined && { accessibilityLabel: resolvedLabel }),
      style: [
        childProps.style,
        Platform.OS === "web" && { cursor: "pointer" as any },
        styleOverride,
      ],
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? defaultCloseLabel}
      onPress={handlePress}
      style={[Platform.OS === "web" && { cursor: "pointer" as any }, styleOverride]}
    >
      {children}
    </Pressable>
  );
}

// ============================================================================
// Compound export
// ============================================================================

const BottomSheet = Object.assign(BottomSheetRoot, {
  Trigger: BottomSheetTrigger,
  Content: BottomSheetContent,
  Handle: BottomSheetHandle,
  Header: BottomSheetHeader,
  Body: BottomSheetBody,
  Footer: BottomSheetFooter,
  Close: BottomSheetClose,
});

export {
  BottomSheet,
  BottomSheetTrigger,
  BottomSheetContent,
  BottomSheetHandle,
  BottomSheetHeader,
  BottomSheetBody,
  BottomSheetFooter,
  BottomSheetClose,
  useBottomSheetContext,
};

export type {
  BottomSheetProps,
  BottomSheetTriggerProps,
  BottomSheetContentProps,
  BottomSheetHandleProps,
  BottomSheetHeaderProps,
  BottomSheetBodyProps,
  BottomSheetFooterProps,
  BottomSheetCloseProps,
};
