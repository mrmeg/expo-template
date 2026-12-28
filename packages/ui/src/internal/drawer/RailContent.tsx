import { useEffectEvent, useLayoutEffect, useState, useRef } from "react";
import { Animated, StyleSheet, Platform, ViewStyle } from "react-native";
import { useTheme } from "../../hooks/useTheme";
import { useOverlayEdge } from "../../hooks/useOverlayEdge";
import { useLitSurface } from "../../hooks/useLitSurface";
import { useReducedMotion } from "../../hooks/useReduceMotion";
import { useAnimatedValue } from "../../lib/useAnimatedValue";
import { WebDocumentScrollOff } from "../../state/webDocumentScroll";
import { durations } from "../../constants/motion";
import { TextColorContext, TextClassContext } from "../../components/StyledText.context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DrawerContentProps } from "../../components/Drawer";
import { useDrawerContext } from "./context";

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
export function DrawerRailContent({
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
