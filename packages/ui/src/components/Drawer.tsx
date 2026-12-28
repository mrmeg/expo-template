import React, { createContext, use, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useState, useReducer, useRef } from "react";
import {
  BackHandler,
  View,
  ViewProps,
  Pressable,
  Animated,
  StyleSheet,
  Platform,
  StyleProp,
  ViewStyle,
  PanResponder,
  PanResponderGestureState,
  GestureResponderEvent,
} from "react-native";
import { Portal } from "@rn-primitives/portal";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
import { Pressable as SlotPressable } from "@rn-primitives/slot";
import { useTheme } from "../hooks/useTheme";
import { useOverlayEdge } from "../hooks/useOverlayEdge";
import { useLitSurface } from "../hooks/useLitSurface";
import { useDimensions } from "../hooks/useDimensions";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { shouldUseNativeDriver } from "../lib/animations";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { useWebDocumentScrollLock, webFixedFill } from "../lib/webDocumentScroll";
import { useWebModalFocus } from "../lib/webModalFocus";
import { composeRefs } from "../lib/composeRefs";
import { WebDocumentScrollOff, useWebDocumentScroll } from "../state/webDocumentScroll";
import { spacing } from "../constants/spacing";
import { durations } from "../constants/motion";
import { TextColorContext, TextClassContext } from "./StyledText.context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SansSerifBoldText } from "./StyledText";
import { translateText } from "../lib/i18n";
import { useReportUncontrolled } from "../lib/reportUncontrolled";

/**
 * Drawer Component with Sub-components
 *
 * A sliding drawer overlay that can appear from left or right side.
 * Supports both controlled and uncontrolled modes.
 * Supports swipe gestures on native platforms and backdrop press to close.
 *
 * @example
 * ```tsx
 * // Uncontrolled (internal state management)
 * <Drawer side="left">
 *   <Drawer.Trigger asChild>
 *     <Button preset="ghost" text="Menu" />
 *   </Drawer.Trigger>
 *   <Drawer.Content>
 *     <Drawer.Header>
 *       <SansSerifBoldText>Menu</SansSerifBoldText>
 *     </Drawer.Header>
 *     <Drawer.Body>
 *       <ItemGroup>
 *         <Item onPress={() => router.push("/inbox")}>
 *           <ItemContent><ItemTitle>Inbox</ItemTitle></ItemContent>
 *         </Item>
 *         <Item onPress={() => router.push("/settings")}>
 *           <ItemContent><ItemTitle>Settings</ItemTitle></ItemContent>
 *         </Item>
 *       </ItemGroup>
 *     </Drawer.Body>
 *     <Drawer.Footer>
 *       <Drawer.Close asChild>
 *         <Button preset="outline" text="Close" />
 *       </Drawer.Close>
 *     </Drawer.Footer>
 *   </Drawer.Content>
 * </Drawer>
 *
 * // Controlled (parent manages state)
 * const [open, setOpen] = useState(false);
 * <Drawer open={open} onOpenChange={setOpen} side="left">
 *   ...
 * </Drawer>
 * ```
 */


// Platform-specific overlay wrapper
const FullWindowOverlay = Platform.OS === "ios" ? RNFullWindowOverlay : React.Fragment;

/**
 * The overlay's layer under web document scrolling: the viewport, above sticky
 * page chrome. A plain object, not `StyleSheet.create`, so an app that never
 * opts in gets no fixed-position rule in its stylesheet.
 *
 * The layer also carries the dim, as its own background from its first
 * render, and fades as a whole, the panel with it (as the Dialog's card fades
 * with its backdrop). Safari on iPhone (seen on iOS 27.2) tints the
 * status-bar and toolbar areas from the outermost fixed element at the
 * window's edge, reading its background colour when that element appears,
 * not on a later colour change. With the dim on a backdrop inside a
 * transparent layer, those areas stayed undimmed under the open drawer.
 */
const documentScrollLayer = { ...webFixedFill, zIndex: 50 } as ViewStyle;

// ============================================================================
// Types
// ============================================================================

type DrawerSide = "left" | "right";

/**
 * Drawer presentation mode.
 * - `"overlay"` (default): modal drawer that slides in over content with a backdrop.
 * - `"rail"`: docked, always-mounted collapsible sidebar (icon strip that expands to
 *   a labeled panel). It is in-flow and pushes sibling content as it grows.
 */
type DrawerVariant = "overlay" | "rail";

interface DrawerContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toggle: () => void;
  side: DrawerSide;
  width: number;
  closeOnBackdropPress: boolean;
  // Rail mode
  variant: DrawerVariant;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  toggleExpanded: () => void;
  collapsedWidth: number;
  expandedWidth: number;
  expandOnHover: boolean;
}

interface DrawerProps {
  /** Controlled open state */
  open?: boolean;
  /** Callback when open state changes */
  onOpenChange?: (open: boolean) => void;
  /** Default open state for uncontrolled mode */
  defaultOpen?: boolean;
  /** Which side the drawer appears from */
  side?: DrawerSide;
  /** Drawer width in pixels or percentage string (overlay mode only) */
  width?: number | `${number}%`;
  /** Whether to close when backdrop is pressed */
  closeOnBackdropPress?: boolean;
  /**
   * Presentation mode. `"overlay"` (default) is the classic modal drawer;
   * `"rail"` is a docked collapsible sidebar. See {@link DrawerVariant}.
   */
  variant?: DrawerVariant;
  /** Collapsed (icon-strip) width in pixels for rail mode. @default 72 */
  collapsedWidth?: number;
  /** Expanded (labeled-panel) width in pixels for rail mode. @default 240 */
  expandedWidth?: number;
  /**
   * Whether the rail expands on hover (web only — native has no hover).
   * @default true on web, false on native
   */
  expandOnHover?: boolean;
  /** Default expanded state for uncontrolled rail mode. @default false */
  defaultExpanded?: boolean;
  /** Controlled expanded state for rail mode */
  expanded?: boolean;
  /** Callback when rail expanded state changes */
  onExpandedChange?: (expanded: boolean) => void;
  /** Children components */
  children: React.ReactNode;
}

interface DrawerTriggerProps {
  /** Use child component as trigger */
  asChild?: boolean;
  /** Children components */
  children: React.ReactNode;
  /** Optional style override */
  style?: StyleProp<ViewStyle>;
}

interface DrawerContentProps extends ViewProps {
  /** Whether to enable swipe gestures (native only) */
  swipeEnabled?: boolean;
  /** Swipe threshold to trigger close (0-1, percentage of width) */
  swipeThreshold?: number;
  /** Velocity threshold for quick swipe */
  velocityThreshold?: number;
  /**
   * Accessible name for the backdrop, which closes an overlay drawer when
   * pressed. The rail has no backdrop.
   * @default translateText("drawer.closeDrawer", "Close drawer")
   */
  backdropLabel?: string;
  /** Optional style override */
  style?: StyleProp<ViewStyle>;
  /** Children components */
  children: React.ReactNode;
}

interface DrawerHeaderProps extends ViewProps {
  /** Custom header content. Used when the structured slots are omitted. */
  children?: React.ReactNode;
  /** Brand or app icon shown before the title. */
  icon?: React.ReactNode;
  /** Header title. Strings receive the package's default drawer title style. */
  title?: React.ReactNode;
  /** Trailing control, such as a close or rail-collapse button. */
  action?: React.ReactNode;
}

interface DrawerBodyProps extends ViewProps {
  children: React.ReactNode;
}

interface DrawerFooterProps extends ViewProps {
  children: React.ReactNode;
}

// ============================================================================
// Context
// ============================================================================

const DrawerContext = createContext<DrawerContextValue | null>(null);

function useDrawerContext() {
  const context = use(DrawerContext);
  if (!context) {
    throw new Error("Drawer components must be used within a Drawer");
  }
  return context;
}

// ============================================================================
// Utility Functions
// ============================================================================

function parseWidth(width: number | `${number}%`, screenWidth: number): number {
  if (typeof width === "number") {
    return width;
  }
  // Parse percentage string
  const percentage = parseFloat(width) / 100;
  return screenWidth * percentage;
}

// ============================================================================
// Reducer for stable state management
// ============================================================================

type DrawerAction = { type: "OPEN" } | { type: "CLOSE" } | { type: "TOGGLE" };

function drawerReducer(state: boolean, action: DrawerAction): boolean {
  switch (action.type) {
  case "OPEN": return true;
  case "CLOSE": return false;
  case "TOGGLE": return !state;  // Always uses current state!
  }
}

// ============================================================================
// Drawer Root Component
// ============================================================================

function DrawerRoot({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  defaultOpen = false,
  side = "left",
  width = 300,
  closeOnBackdropPress = true,
  variant = "overlay",
  collapsedWidth = 72,
  expandedWidth = 240,
  expandOnHover: expandOnHoverProp,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange: controlledOnExpandedChange,
  children,
}: DrawerProps) {
  // Resolved in the body rather than as a default parameter: the React
  // Compiler can't reorder a computed default, and skipped the component.
  const expandOnHover = expandOnHoverProp === undefined ? Platform.OS === "web" : expandOnHoverProp;

  // Use reducer for stable state management - dispatch is stable and reducer always gets current state
  const [internalOpen, dispatch] = useReducer(drawerReducer, defaultOpen);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  useReportUncontrolled(internalOpen, isControlled, controlledOnOpenChange);

  // Rail expand/collapse state (mirrors the open machinery: controlled or uncontrolled)
  const [internalExpanded, expandedDispatch] = useReducer(drawerReducer, defaultExpanded);
  const isExpandedControlled = controlledExpanded !== undefined;
  const expanded = isExpandedControlled ? controlledExpanded : internalExpanded;
  useReportUncontrolled(internalExpanded, isExpandedControlled, controlledOnExpandedChange);

  const setExpanded = (newExpanded: boolean) => {
    if (isExpandedControlled) {
      controlledOnExpandedChange?.(newExpanded);
    } else {
      expandedDispatch({ type: newExpanded ? "OPEN" : "CLOSE" });
    }
  };

  const toggleExpanded = () => {
    if (isExpandedControlled) {
      controlledOnExpandedChange?.(!controlledExpanded);
    } else {
      expandedDispatch({ type: "TOGGLE" });
    }
  };

  // Stable toggle function - dispatch is stable across renders
  const toggle = () => {
    if (isControlled) {
      // For controlled mode, we need to call the callback with the toggled value
      // We use a functional update pattern via dispatch to ensure we get current state
      controlledOnOpenChange?.(!controlledOpen);
    } else {
      dispatch({ type: "TOGGLE" });
    }
  };

  // Handler for explicit open/close actions
  const onOpenChange = (newOpen: boolean) => {
    if (isControlled) {
      controlledOnOpenChange?.(newOpen);
    } else {
      dispatch({ type: newOpen ? "OPEN" : "CLOSE" });
    }
  };

  // useDimensions reacts to rotation / split-screen, unlike Dimensions.get.
  const { width: screenWidth } = useDimensions();
  const parsedWidth = parseWidth(width, screenWidth);

  const contextValue: DrawerContextValue = {
    open,
    onOpenChange,
    toggle,
    side,
    width: parsedWidth,
    closeOnBackdropPress,
    variant,
    expanded,
    setExpanded,
    toggleExpanded,
    collapsedWidth,
    expandedWidth,
    expandOnHover,
  };

  return (
    <DrawerContext.Provider value={contextValue}>
      {children}
    </DrawerContext.Provider>
  );
}

// ============================================================================
// Drawer Trigger Component
// ============================================================================

function DrawerTrigger({ asChild, children, style: styleOverride }: DrawerTriggerProps) {
  const { toggle } = useDrawerContext();

  // Use toggle directly - it reads current state from a ref, avoiding stale closures
  const handlePress = () => {
    toggle();
  };

  if (asChild && React.isValidElement(children)) {
    // Clone child and inject onPress directly instead of using SlotPressable
    return React.cloneElement(children as React.ReactElement<any>, {
      onPress: handlePress,
      accessibilityRole: "button",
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
      accessibilityRole="button"
      style={[
        Platform.OS === "web" && { cursor: "pointer" as any },
        styleOverride,
      ]}
    >
      {children}
    </Pressable>
  );
}

// ============================================================================
// Drawer ToggleCollapse Component (rail mode expand/collapse)
// ============================================================================

interface DrawerToggleCollapseProps {
  /** Use child component as the toggle */
  asChild?: boolean;
  /** Children components */
  children: React.ReactNode;
  /** Optional style override */
  style?: StyleProp<ViewStyle>;
  /** Accessible name for the toggle. Defaults to translated "Collapse sidebar" / "Expand sidebar". */
  accessibilityLabel?: string;
}

/**
 * Toggles the rail's expanded state. Native has no hover, so a rail needs an
 * explicit expand/collapse control; this provides it. On web it works too and
 * coexists with `expandOnHover`.
 */
function DrawerToggleCollapse({
  asChild,
  children,
  style: styleOverride,
  accessibilityLabel: accessibilityLabelProp,
}: DrawerToggleCollapseProps) {
  const { expanded, toggleExpanded } = useDrawerContext();
  const defaultLabel = expanded
    ? (translateText("drawer.collapseSidebar", "Collapse sidebar") ?? "Collapse sidebar")
    : (translateText("drawer.expandSidebar", "Expand sidebar") ?? "Expand sidebar");

  const handlePress = () => {
    toggleExpanded();
  };

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    const childProps = child.props as Record<string, unknown>;
    const resolvedLabel =
      (childProps.accessibilityLabel as string | undefined) ?? accessibilityLabelProp ?? defaultLabel;
    return React.cloneElement(child, {
      onPress: handlePress,
      accessibilityRole: (childProps.accessibilityRole as string | undefined) ?? "button",
      accessibilityLabel: resolvedLabel,
      style: [
        childProps.style,
        Platform.OS === "web" && { cursor: "pointer" as any },
        styleOverride,
      ],
    });
  }

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabelProp ?? defaultLabel}
      style={[
        Platform.OS === "web" && { cursor: "pointer" as any },
        styleOverride,
      ]}
    >
      {children}
    </Pressable>
  );
}

// ============================================================================
// Drawer Content Component
// ============================================================================

/**
 * DrawerContent dispatches to the overlay or rail implementation based on the
 * `variant` set on the Drawer root. Both implementations are separate components
 * so their hooks never run conditionally.
 */
function DrawerContent(props: DrawerContentProps) {
  const { variant } = useDrawerContext();
  if (variant === "rail") {
    return <DrawerRailContent {...props} />;
  }
  return <DrawerOverlayContent {...props} />;
}

function DrawerOverlayContent({
  swipeEnabled = true,
  swipeThreshold = 0.3,
  velocityThreshold = 500,
  backdropLabel,
  style: styleOverride,
  children,
  ...props
}: DrawerContentProps) {
  const drawerContext = useDrawerContext();
  const { open, onOpenChange, side, width, closeOnBackdropPress } = drawerContext;
  // One entry per drawer: the host keeps one element per name, so a second
  // open drawer under a shared name would replace the first.
  const portalName = `drawer-portal-${useId()}`;
  const { theme } = useTheme();
  const overlayEdge = useOverlayEdge();
  // `surface: "lit"`: a band of accent light across the panel's top.
  const lit = useLitSurface("panel");
  const insets = useSafeAreaInsets();
  // Under reduce motion every open, close and swipe-release move takes 0 ms.
  const reduceMotion = useReducedMotion();
  const motionMs = reduceMotion ? 0 : durations.normal;
  // Web document scrolling: the page behind an open drawer stays put, and the
  // layer below is pinned to the viewport instead of the (taller) page.
  const documentScroll = useWebDocumentScroll();
  useWebDocumentScrollLock(documentScroll && open);
  // Web modal focus trap, background `aria-hidden`, and focus restoration on close.
  const modalPanelRef = useWebModalFocus(open);
  const { ref: forwardedRef, ...restProps } = props as DrawerContentProps & { ref?: React.Ref<unknown> };
  const surfaceRef = useRef<unknown>(null);
  const panelRef = useMemo(
    () => composeRefs(modalPanelRef, surfaceRef, forwardedRef),
    [modalPanelRef, forwardedRef],
  );

  // Animation values, allocated once. Both start closed: a drawer that mounts
  // open slides in from there (see the open-change effect below).
  const closedPosition = side === "left" ? -width : width;
  const translateX = useAnimatedValue(closedPosition);
  const backdropOpacity = useAnimatedValue(0);

  // Track if drawer is actually visible (for unmounting after close animation)
  const [isVisible, setIsVisible] = useState(open);

  // Opening marks the panel visible in the same render, so it stays mounted
  // through the close animation that follows. State adjusted during render
  // (React re-runs the render before committing it), keyed on `open` changing.
  const [previousOpenProp, setPreviousOpenProp] = useState(open);
  if (open !== previousOpenProp) {
    setPreviousOpenProp(open);
    if (open && !isVisible) {
      setIsVisible(true);
    }
  }

  // Track what we last animated to - persists across renders
  const lastOpenRef = useRef<boolean | null>(null);

  // Track running animation to properly cancel it
  const runningAnimationRef = useRef<Animated.CompositeAnimation | null>(null);

  // Use semantic foreground color for text on background
  const textColor = theme.colors.foreground;

  // Animate when `open` changes. Runs in the commit's layout phase, before
  // the frame paints, and reads that commit's position and width.
  const animateOpenChange = useEffectEvent((nextOpen: boolean) => {
    const previousOpen = lastOpenRef.current;
    if (nextOpen === previousOpen) return;
    lastOpenRef.current = nextOpen;

    // Stop any running animations immediately
    if (runningAnimationRef.current) {
      runningAnimationRef.current.stop();
      runningAnimationRef.current = null;
    }

    if (nextOpen) {
      // If this is the first run (previousOpen is null), start from closed.
      // Otherwise animate from current position (handles mid-animation toggle)
      if (previousOpen === null) {
        translateX.setValue(closedPosition);
        backdropOpacity.setValue(0);
      }

      // Animate to open position from wherever we are
      const animation = Animated.parallel([
        Animated.timing(translateX, {
          toValue: 0,
          duration: motionMs,
          useNativeDriver: shouldUseNativeDriver,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: motionMs,
          useNativeDriver: shouldUseNativeDriver,
        }),
      ]);

      runningAnimationRef.current = animation;
      animation.start(({ finished }) => {
        if (finished) {
          runningAnimationRef.current = null;
        }
      });
    } else if (previousOpen === true) {
      // Closing - only animate if we were actually open (skip mount when drawer starts closed)
      const animation = Animated.parallel([
        Animated.timing(translateX, {
          toValue: closedPosition,
          duration: motionMs,
          useNativeDriver: shouldUseNativeDriver,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: motionMs,
          useNativeDriver: shouldUseNativeDriver,
        }),
      ]);

      runningAnimationRef.current = animation;
      animation.start(({ finished }) => {
        runningAnimationRef.current = null;
        // Only hide if animation completed (wasn't interrupted)
        if (finished) {
          setIsVisible(false);
        }
      });
    }
  });

  useLayoutEffect(() => {
    animateOpenChange(open);
  }, [open]);

  // A swipe release, handed from the pan responder (built once, below) to the
  // commit's layout phase, so the settle animation reads this render's reduce
  // motion setting instead of the first render's. On native that first read
  // is `false` until the OS answers. Each release is a fresh object, so it
  // re-runs the effect even when the decision repeats.
  const [swipeRelease, setSwipeRelease] = useState<{ close: boolean } | null>(null);

  const settleSwipe = useEffectEvent((close: boolean) => {
    // Under reduce motion the panel settles with a 0 ms timing in place of
    // the spring, and the backdrop with it.
    const panelTarget = close ? closedPosition : 0;
    const panel = reduceMotion
      ? Animated.timing(translateX, {
        toValue: panelTarget,
        duration: 0,
        useNativeDriver: shouldUseNativeDriver,
      })
      : Animated.spring(translateX, {
        toValue: panelTarget,
        tension: 65,
        friction: 11,
        useNativeDriver: shouldUseNativeDriver,
      });
    const backdrop = Animated.timing(backdropOpacity, {
      toValue: close ? 0 : 1,
      duration: reduceMotion ? 0 : close ? durations.normal : durations.fast,
      useNativeDriver: shouldUseNativeDriver,
    });
    const animation = Animated.parallel([panel, backdrop]);

    if (close) {
      animation.start(() => {
        onOpenChange(false);
        setIsVisible(false);
      });
    } else {
      // Snap back to open
      animation.start();
    }
  });

  useLayoutEffect(() => {
    if (swipeRelease) settleSwipe(swipeRelease.close);
  }, [swipeRelease]);

  // Create pan responder for swipe gestures (native only). Built once, from
  // the first render's props, like the ref it replaces.
  const [panResponder] = useState(() =>
    Platform.OS !== "web" && swipeEnabled
      ? PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (
          _evt: GestureResponderEvent,
          gestureState: PanResponderGestureState
        ) => {
          // Only respond to horizontal swipes
          const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
          const isSignificant = Math.abs(gestureState.dx) > 10;

          // For left drawer, only respond to leftward swipes (negative dx)
          // For right drawer, only respond to rightward swipes (positive dx)
          const isCorrectDirection =
            (side === "left" && gestureState.dx < 0) ||
            (side === "right" && gestureState.dx > 0);

          return isHorizontal && isSignificant && isCorrectDirection;
        },
        onPanResponderMove: (
          _evt: GestureResponderEvent,
          gestureState: PanResponderGestureState
        ) => {
          // Clamp the translation
          let translation: number;
          if (side === "left") {
            // Left drawer: allow negative translation (closing)
            translation = Math.min(0, Math.max(-width, gestureState.dx));
          } else {
            // Right drawer: allow positive translation (closing)
            translation = Math.max(0, Math.min(width, gestureState.dx));
          }

          translateX.setValue(translation);

          // Update backdrop opacity based on drawer position
          const progress = 1 - Math.abs(translation) / width;
          backdropOpacity.setValue(progress);
        },
        onPanResponderRelease: (
          _evt: GestureResponderEvent,
          gestureState: PanResponderGestureState
        ) => {
          const velocity = side === "left" ? -gestureState.vx : gestureState.vx;
          const translation = Math.abs(gestureState.dx);

          // Determine if we should close
          const shouldClose =
            translation > width * swipeThreshold || velocity > velocityThreshold / 1000;

          // Animate to closed or snap back open: see `settleSwipe` above.
          setSwipeRelease({ close: shouldClose });
        },
      })
      : null
  );

  // Handle backdrop press
  const handleBackdropPress = () => {
    if (closeOnBackdropPress) {
      onOpenChange(false);
    }
  };

  // The keys that dismiss a modal: Android's Back and, on web, Escape. Without
  // them Back left the screen with the drawer still open, and a keyboard user
  // had no way out. An Escape that a layer inside the drawer already handled
  // (an open menu or select) is left alone, and so is one meant for a modal that
  // opened over the drawer, which is above it and closes first: a `BottomSheet`
  // (a `<dialog>` on web), a React Native `Modal` (a `div` that closes on keyup,
  // so it has not handled this keydown yet) or another drawer.
  const dismiss = useEffectEvent(() => onOpenChange(false));
  useEffect(() => {
    if (!open) return undefined;
    if (Platform.OS === "android") {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        dismiss();
        return true;
      });
      return () => subscription.remove();
    }
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const openModals = () =>
        typeof document.querySelectorAll === "function"
          ? Array.from(document.querySelectorAll("dialog[open], [aria-modal=\"true\"]"))
          : [];
      const below = new Set(openModals());
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        // This drawer's own panel is one of them, and so is a modal it sits in.
        const panel = surfaceRef.current as Node | null;
        if (openModals().some((modal) => !below.has(modal) && !(panel && modal.contains(panel)))) return;
        event.preventDefault();
        dismiss();
      };
      document.addEventListener("keydown", onKeyDown);
      return () => document.removeEventListener("keydown", onKeyDown);
    }
    return undefined;
  }, [open]);

  // Don't render if not visible
  if (!isVisible && !open) {
    return null;
  }

  // Shadow in light, border in dark and more contrast.
  const edgeStyle = StyleSheet.flatten(overlayEdge("soft"));

  const drawerStyle: ViewStyle = {
    position: "absolute",
    top: 0,
    bottom: 0,
    width,
    [side]: 0,
    // App chrome sits on the sunken tier so it reads as a layer beneath the
    // content pane rather than the same surface.
    backgroundColor: theme.colors.surfaceSunken,
    ...(side === "left"
      ? { borderRightWidth: 1 }
      : { borderLeftWidth: 1 }),
    ...edgeStyle,
    ...lit,
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
    ...(Platform.OS === "web" && { zIndex: 51, outlineStyle: "none" as any }),
  };

  const layerContent = (
    <>
      {/* Backdrop. Under web document scrolling the dim is the layer's. */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          documentScroll
            ? undefined
            : {
              backgroundColor: theme.colors.overlay,
              opacity: backdropOpacity,
            },
          Platform.OS === "web" && { zIndex: 50 },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleBackdropPress}
          accessibilityRole="button"
          accessibilityLabel={backdropLabel ?? translateText("drawer.closeDrawer", "Close drawer") ?? "Close drawer"}
        />
      </Animated.View>

      {/* Drawer Panel */}
      <Animated.View
        ref={panelRef as any}
        style={[
          drawerStyle,
          {
            transform: [{ translateX }],
          },
          styleOverride && typeof styleOverride !== "function"
            ? StyleSheet.flatten(styleOverride)
            : undefined,
        ]}
        accessibilityViewIsModal={true}
        {...(Platform.OS === "web" && {
          role: "dialog",
          "aria-modal": true,
          tabIndex: -1,
        } as any)}
        {...(panResponder ? panResponder.panHandlers : {})}
        {...restProps}
      >
        <TextColorContext.Provider value={textColor}>
          <TextClassContext.Provider value="">
            <WebDocumentScrollOff>{children}</WebDocumentScrollOff>
          </TextClassContext.Provider>
        </TextColorContext.Provider>
      </Animated.View>
    </>
  );

  const contentElement = (
    <Portal name={portalName}>
      <FullWindowOverlay>
        {/* Re-provide context inside Portal since Portal breaks context tree */}
        <DrawerContext.Provider value={drawerContext}>
          {documentScroll ? (
            // Fixed under web document scrolling: the portal host sits in the
            // page, which is taller than the window once the document scrolls.
            // Its own z-index keeps it above the page's sticky chrome, and it
            // carries the dim (see `documentScrollLayer`).
            <Animated.View
              style={[
                documentScrollLayer,
                { backgroundColor: theme.colors.overlay, opacity: backdropOpacity },
              ]}
            >
              {layerContent}
            </Animated.View>
          ) : (
            <View style={StyleSheet.absoluteFill}>{layerContent}</View>
          )}
        </DrawerContext.Provider>
      </FullWindowOverlay>
    </Portal>
  );

  return contentElement;
}

// ============================================================================
// Drawer Rail Content Component
// ============================================================================

/**
 * Rail variant of DrawerContent: a docked, always-mounted collapsible sidebar.
 *
 * Native open model: the rail is always docked and collapsed; `Drawer.ToggleCollapse`
 * (or hover on web) expands it. It is decoupled from the overlay `open` state — there
 * is no slide-in/unmount.
 *
 * Layout model: the rail is **in-flow** and pushes sibling content. The panel itself
 * occupies layout width (`collapsedWidth` → `expandedWidth`); animating that width
 * reflows whatever renders beside it. Put the rail and the content in a
 * `flexDirection: "row"` container so the content claims the remaining space.
 */
function DrawerRailContent({
  // Overlay-only props are accepted (shared DrawerContentProps) but ignored in rail mode.
  swipeEnabled: _swipeEnabled,
  swipeThreshold: _swipeThreshold,
  velocityThreshold: _velocityThreshold,
  backdropLabel: _backdropLabel,
  style: styleOverride,
  children,
  ...props
}: DrawerContentProps) {
  const { side, expanded, collapsedWidth, expandedWidth, expandOnHover } =
    useDrawerContext();
  const { theme } = useTheme();
  const overlayEdge = useOverlayEdge();
  // `surface: "lit"`: a band of accent light across the panel's top.
  const lit = useLitSurface("panel");
  const insets = useSafeAreaInsets();

  // Hover is a transient "peek" tracked locally; the pinned state comes from
  // `expanded` (toggle / controlled prop). The rail is open when either is true,
  // so hovering then leaving never clears a pin the toggle set — they don't
  // share one piece of state. Hover is web-only (native has no pointer).
  const [hovered, setHovered] = useState(false);

  // If the rail is explicitly collapsed (toggle / controlled prop flips
  // `expanded` true→false) while the pointer is still over it, the active hover
  // would instantly re-expand it and the collapse would look like a no-op.
  // Suppress the current hover session in that case; a fresh mouse-enter clears
  // the suppression so peek-on-hover works again. State adjusted during the
  // render that the `expanded` change already triggers: React re-runs that
  // render with the suppression applied before committing it.
  const [hoverSuppressed, setHoverSuppressed] = useState(false);
  const [previousExpanded, setPreviousExpanded] = useState(expanded);
  if (previousExpanded !== expanded) {
    setPreviousExpanded(expanded);
    if (previousExpanded && !expanded && hovered) {
      setHoverSuppressed(true);
    }
  }

  const effectiveExpanded =
    expanded || (expandOnHover && hovered && !hoverSuppressed);

  const textColor = theme.colors.foreground;
  const targetWidth = effectiveExpanded ? expandedWidth : collapsedWidth;

  // Under reduce motion the width jumps on both platforms.
  const reduceMotion = useReducedMotion();

  // Native animates width via Animated.Value (layout prop → useNativeDriver: false).
  // Web sets the width directly and lets the inline CSS `transition` animate it.
  const widthAnim = useAnimatedValue(targetWidth);

  // Start the native width animation when expansion changes, in the commit's
  // layout phase (before the frame paints), mirroring the overlay's open-change
  // effect above. Skip the first run: the Animated.Value is already
  // initialized to the current target, so there is nothing to animate toward
  // on mount.
  const lastExpandedRef = useRef<boolean | null>(null);
  const animateExpandedChange = useEffectEvent((nextExpanded: boolean) => {
    if (Platform.OS === "web" || nextExpanded === lastExpandedRef.current) return;
    const previousAnimatedExpanded = lastExpandedRef.current;
    lastExpandedRef.current = nextExpanded;
    if (previousAnimatedExpanded !== null) {
      Animated.timing(widthAnim, {
        toValue: targetWidth,
        duration: reduceMotion ? 0 : durations.normal,
        useNativeDriver: false,
      }).start();
    }
  });

  useLayoutEffect(() => {
    animateExpandedChange(effectiveExpanded);
  }, [effectiveExpanded]);

  // Collapsed, the rail is in-flow chrome: its border is the edge. Expanded, it
  // floats over the content: shadow in light, border in dark and more contrast.
  const shadowStyle = effectiveExpanded
    ? StyleSheet.flatten(overlayEdge("elevated"))
    : undefined;

  // The rail is in-flow: its own width is what content sits beside, so growing it
  // pushes that content. No absolute positioning, no spacer.
  const panelStyle: Animated.WithAnimatedValue<ViewStyle> = {
    width: Platform.OS === "web" ? targetWidth : widthAnim,
    overflow: "hidden",
    // Rail chrome sits on the sunken tier, one step below the content pane.
    backgroundColor: theme.colors.surfaceSunken,
    borderColor: theme.colors.border,
    ...(side === "left" ? { borderRightWidth: 1 } : { borderLeftWidth: 1 }),
    ...lit,
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
    ...(Platform.OS === "web" && {
      transition: reduceMotion
        ? "box-shadow 0.18s ease, border-color 0.18s ease"
        : "width 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease",
    }),
  };

  // Hover-to-expand is web-only; native relies on Drawer.ToggleCollapse. These
  // only toggle the transient hover state — they never touch the pinned
  // `expanded`, so leaving the rail can't collapse a toggle-pinned panel. A
  // fresh mouse-enter clears any hover suppression left by an in-place collapse.
  const hoverHandlers =
    Platform.OS === "web" && expandOnHover
      ? {
        onMouseEnter: () => {
          setHoverSuppressed(false);
          setHovered(true);
        },
        onMouseLeave: () => {
          setHoverSuppressed(false);
          setHovered(false);
        },
      }
      : {};

  return (
    <Animated.View
      style={[
        panelStyle,
        shadowStyle,
        styleOverride && typeof styleOverride !== "function"
          ? StyleSheet.flatten(styleOverride)
          : undefined,
      ]}
      {...(Platform.OS === "web" && ({ role: "navigation", ...hoverHandlers } as any))}
      {...props}
    >
      <TextColorContext.Provider value={textColor}>
        <TextClassContext.Provider value="">
          {/* The rail is not the page: a Screen scroll inside keeps its own scroll view. */}
          <WebDocumentScrollOff>{children}</WebDocumentScrollOff>
        </TextClassContext.Provider>
      </TextColorContext.Provider>
    </Animated.View>
  );
}

// ============================================================================
// Drawer Header Component
// ============================================================================

function DrawerHeader({
  children,
  icon,
  title,
  action,
  style,
  ...props
}: DrawerHeaderProps) {
  const { theme } = useTheme();
  const { variant, expandedWidth } = useDrawerContext();
  const usesStructuredLayout =
    icon !== undefined || title !== undefined || action !== undefined;
  const structuredRowWidth =
    variant === "rail" ? Math.max(0, expandedWidth - spacing.md * 2) : undefined;

  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        },
        usesStructuredLayout && {
          minHeight: 56,
          paddingVertical: spacing.sm,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
        },
        usesStructuredLayout && variant === "rail" && {
          overflow: "hidden",
        },
        style,
      ]}
      {...props}
    >
      {usesStructuredLayout ? (
        <View
          style={{
            flex: variant === "rail" ? undefined : 1,
            flexShrink: variant === "rail" ? 0 : 1,
            width: structuredRowWidth,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
          }}
        >
          {icon === undefined ? null : (
            <View style={{ flexShrink: 0 }}>{icon}</View>
          )}
          {title === undefined ? null : (
            <View style={{ flex: 1, minWidth: 0 }}>
              {typeof title === "string" || typeof title === "number" ? (
                <SansSerifBoldText
                  numberOfLines={1}
                  selectable={false}
                  style={{ fontSize: 16, lineHeight: 20 }}
                >
                  {title}
                </SansSerifBoldText>
              ) : (
                title
              )}
            </View>
          )}
          {action === undefined ? null : (
            <View
              style={{
                flexShrink: 0,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {action}
            </View>
          )}
        </View>
      ) : (
        children
      )}
    </View>
  );
}

// ============================================================================
// Drawer Body Component
// ============================================================================

function DrawerBody({ children, style, ...props }: DrawerBodyProps) {
  return (
    <View
      style={[
        {
          flex: 1,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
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
// Drawer Footer Component
// ============================================================================

function DrawerFooter({ children, style, ...props }: DrawerFooterProps) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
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
// Close Button Hook (for programmatic close from within drawer)
// ============================================================================

function useDrawerClose() {
  const { onOpenChange } = useDrawerContext();
  return () => onOpenChange(false);
}

// ============================================================================
// Drawer Close Component (for close buttons inside drawer)
// ============================================================================

interface DrawerCloseProps {
  /** Use child component as close button */
  asChild?: boolean;
  /** Children components */
  children: React.ReactNode;
  /** Optional style override */
  style?: StyleProp<ViewStyle>;
  /** Accessible name for the close button. @default translateText("drawer.close", "Close") */
  accessibilityLabel?: string;
}

function DrawerClose({ asChild, children, style: styleOverride, accessibilityLabel }: DrawerCloseProps) {
  const { onOpenChange } = useDrawerContext();
  const resolvedLabel = accessibilityLabel ?? translateText("drawer.close", "Close") ?? "Close";

  const handlePress = () => {
    onOpenChange(false);
  };

  if (asChild) {
    return (
      <SlotPressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={resolvedLabel}
        style={[
          Platform.OS === "web" && { cursor: "pointer" as any },
          styleOverride,
        ]}
      >
        {children}
      </SlotPressable>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={resolvedLabel}
      style={[
        Platform.OS === "web" && { cursor: "pointer" as any },
        styleOverride,
      ]}
    >
      {children}
    </Pressable>
  );
}

const Drawer = Object.assign(DrawerRoot, {
  Trigger: DrawerTrigger,
  Content: DrawerContent,
  Header: DrawerHeader,
  Body: DrawerBody,
  Footer: DrawerFooter,
  Close: DrawerClose,
  ToggleCollapse: DrawerToggleCollapse,
});

export {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerBody,
  DrawerFooter,
  DrawerClose,
  DrawerToggleCollapse,
  useDrawerClose,
};

export type {
  DrawerProps,
  DrawerVariant,
  DrawerTriggerProps,
  DrawerContentProps,
  DrawerHeaderProps,
  DrawerBodyProps,
  DrawerFooterProps,
  DrawerCloseProps,
  DrawerToggleCollapseProps,
};
