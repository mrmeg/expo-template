import React, { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useState, useRef } from "react";
import {
  BackHandler,
  View,
  Pressable,
  Animated,
  StyleSheet,
  Platform,
  ViewStyle,
  PanResponder,
  PanResponderGestureState,
  GestureResponderEvent,
} from "react-native";
import { Portal } from "@rn-primitives/portal";
import { useTheme } from "../../hooks/useTheme";
import { useOverlayEdge } from "../../hooks/useOverlayEdge";
import { useLitSurface } from "../../hooks/useLitSurface";
import { useReducedMotion } from "../../hooks/useReduceMotion";
import { shouldUseNativeDriver } from "../../lib/animations";
import { useAnimatedValue } from "../../lib/useAnimatedValue";
import { useWebDocumentScrollLock, webFixedFill } from "../../lib/webDocumentScroll";
import { ModalLayer } from "../../lib/modalLayer";
import { useReturnFocus, useScreenReaderFocus } from "../../lib/screenReaderFocus";
import { useWebModalFocus } from "../../lib/webModalFocus";
import { composeRefs } from "../../lib/composeRefs";
import { WebDocumentScrollOff, useWebDocumentScroll } from "../../state/webDocumentScroll";
import { durations } from "../../constants/motion";
import { TextColorContext, TextClassContext } from "../../components/StyledText.context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { translateText } from "../../lib/i18n";
import type { DrawerContentProps } from "../../components/Drawer";
import { DrawerContext, useDrawerContext } from "./context";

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

/** A timing animation on the native driver where the platform has one. */
function timing(value: Animated.Value, toValue: number, duration: number) {
  return Animated.timing(value, { toValue, duration, useNativeDriver: shouldUseNativeDriver });
}

export function DrawerOverlayContent({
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
  const modalPanelRef = useWebModalFocus(open, drawerContext.returnFocusRef);
  const { ref: forwardedRef, ...restProps } = props as DrawerContentProps & { ref?: React.Ref<unknown> };
  const surfaceRef = useRef<unknown>(null);
  const { triggerRef, returnFocusRef } = drawerContext;
  useScreenReaderFocus(open, surfaceRef, returnFocusRef ? undefined : triggerRef, motionMs);
  useReturnFocus(open, returnFocusRef);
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

  // Animate when `open` changes. Runs in the commit's layout phase, before
  // the frame paints, and reads that commit's position and width.
  const animateOpenChange = useEffectEvent((nextOpen: boolean) => {
    const previousOpen = lastOpenRef.current;
    if (nextOpen === previousOpen) return;
    lastOpenRef.current = nextOpen;

    runningAnimationRef.current?.stop();
    runningAnimationRef.current = null;
    // Closing animates only from open: a drawer that mounts closed has nothing to do.
    if (!nextOpen && previousOpen !== true) return;

    // The first open starts from closed; a later one from wherever the panel
    // is (a toggle mid-animation).
    if (nextOpen && previousOpen === null) {
      translateX.setValue(closedPosition);
      backdropOpacity.setValue(0);
    }
    const animation = Animated.parallel([
      timing(translateX, nextOpen ? 0 : closedPosition, motionMs),
      timing(backdropOpacity, nextOpen ? 1 : 0, motionMs),
    ]);
    runningAnimationRef.current = animation;
    animation.start(({ finished }) => {
      if (finished || !nextOpen) runningAnimationRef.current = null;
      // Only hide once a close completed (wasn't interrupted).
      if (finished && !nextOpen) setIsVisible(false);
    });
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
      ? timing(translateX, panelTarget, 0)
      : Animated.spring(translateX, {
        toValue: panelTarget,
        tension: 65,
        friction: 11,
        useNativeDriver: shouldUseNativeDriver,
      });
    const backdrop = timing(
      backdropOpacity,
      close ? 0 : 1,
      reduceMotion ? 0 : close ? durations.normal : durations.fast,
    );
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

  const handleBackdropPress = () => {
    if (closeOnBackdropPress) onOpenChange(false);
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
        // Without a role TalkBack did not take the focus to the panel: it went to
        // the backdrop's button.
        {...(Platform.OS === "android" && { role: "dialog" as const })}
        {...(Platform.OS === "web" && {
          role: "dialog",
          "aria-modal": true,
          tabIndex: -1,
        } as any)}
        {...(panResponder ? panResponder.panHandlers : {})}
        {...restProps}
      >
        <TextColorContext.Provider value={theme.colors.foreground}>
          <TextClassContext.Provider value="">
            <WebDocumentScrollOff>{children}</WebDocumentScrollOff>
          </TextClassContext.Provider>
        </TextColorContext.Provider>
      </Animated.View>
    </>
  );

  return (
    <Portal name={portalName}>
      <ModalLayer key={portalName} id={portalName} open={open}>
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
      </ModalLayer>
    </Portal>
  );
}
