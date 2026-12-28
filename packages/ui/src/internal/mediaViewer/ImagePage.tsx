import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Platform,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type PanResponderGestureState,
} from "react-native";
import { palette } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { shouldUseNativeDriver } from "../../lib/animations";
import {
  IDENTITY_TRANSFORM,
  clampScale,
  clampTransform,
  distanceBetween,
  doubleTapTransform,
  dragIntent,
  isDoubleTap,
  isTap,
  isZoomed,
  midpointOf,
  pinchTransform,
  settleTransform,
  shouldCapturePinch,
  shouldRefuseTermination,
  stepScale,
  zoomAround,
  DOUBLE_TAP_MS,
  type PinchStart,
  type Point,
  type Size,
  type TapSample,
  type ZoomGeometry,
  type ZoomTransform,
} from "../../lib/mediaZoom";
import { useAnimatedValue } from "../../lib/useAnimatedValue";
import { attachZoomEvents } from "../../lib/webZoomEvents";
import { Icon } from "../../components/Icon";
import { Image } from "../../components/Image";
import { StyledText } from "../../components/StyledText";
import { stateSurfaceProps } from "../../lib/stateSurface";
import {
  type ZoomCommands,
  type ImageItem,
  styles,
  webSnap,
  copy,
  isWeb,
  type PageCommon,
  hiddenWhenInactive,
} from "./shared";

/** What a failed picture shows: a black frame, not the muted surface, so it matches the viewer. */
function ImageError() {
  return (
    <View style={[styles.fill, styles.errorFrame]}>
      <Icon name="image-off" size={spacing.iconMd} color={palette.white} />
      <StyledText semantic="caption" selectable={false} style={styles.errorText}>
        {copy("media.imageError", "Image failed to load")}
      </StyledText>
    </View>
  );
}

interface TouchBankEntry {
  touchActive?: boolean;
  currentPageX: number;
  currentPageY: number;
}

interface TouchHistory {
  touchBank?: (TouchBankEntry | undefined)[];
  numberActiveTouches?: number;
}

/** The pages the active fingers are on, from the responder system's own touch history (the same on native and web). */
function activeTouches(event: GestureResponderEvent): Point[] {
  const history = (event as unknown as { touchHistory?: TouchHistory }).touchHistory;
  const points: Point[] = [];
  for (const touch of history?.touchBank ?? []) {
    if (touch?.touchActive) points.push({ x: touch.currentPageX, y: touch.currentPageY });
  }
  return points;
}

interface ImagePageProps extends PageCommon {
  item: ImageItem;
  zoom: boolean;
  maxZoom: number;
  doubleTapZoom: number;
  commands: React.RefObject<ZoomCommands | null>;
  onZoomChange(key: string, zoomed: boolean): void;
  onPinchChange(key: string, pinching: boolean): void;
  onTap(): void;
  /** Screen-reader next (`1`) and previous (`-1`). */
  onStep(direction: 1 | -1): void;
  /** Screen-reader escape. */
  onEscape(): void;
}

/**
 * An image page with zoom: the contain-fit picture in a page-sized frame,
 * transformed about its center (`mediaZoom` documents the model).
 *
 * One `PanResponder` takes the touch at its start, like a `Pressable` does:
 * a swipe the pager wants is taken away from it by the platform scroller, a
 * second finger is captured so the pager never gets a pinch, and while
 * pinching or zoomed it refuses to give the touch up. The transform lives in
 * `Animated.Value`s (transform only, so the native driver is allowed) and in
 * a plain mirror the gesture math reads.
 */
export function ImagePage(props: ImagePageProps) {
  const { item, active, width, height, zoom, swipeToDismiss, testID } = props;
  const latest = useRef(props);
  latest.current = props;

  const scale = useAnimatedValue(1);
  const translateX = useAnimatedValue(0);
  const translateY = useAnimatedValue(0);
  const [zoomedLocal, setZoomedLocal] = useState(false);
  const [dragging, setDragging] = useState(false);

  const controller = useState(() => {
    const transform = { current: IDENTITY_TRANSFORM as ZoomTransform };
    const natural = { current: null as Size | null };
    const animation = { current: null as Animated.CompositeAnimation | null };
    const zoomedFlag = { current: false };
    const tapTimer = { current: null as ReturnType<typeof setTimeout> | null };
    const lastTap = { current: null as TapSample | null };
    const session = {
      startTime: 0,
      pinch: null as PinchStart | null,
      pinched: false,
      pinching: false,
      dismissing: false,
      intent: undefined as "vertical" | "horizontal" | undefined,
      moved: false,
      base: { transform: IDENTITY_TRANSFORM as ZoomTransform, dx: 0, dy: 0 },
    };

    const geometry = (): ZoomGeometry => ({
      natural: natural.current,
      viewport: { width: latest.current.width, height: latest.current.height },
    });
    const options = () => ({ maxZoom: latest.current.maxZoom, geometry: geometry() });
    const centered = (point: Point): Point => ({
      x: point.x - latest.current.width / 2,
      y: point.y - latest.current.height / 2,
    });

    const reportZoom = (next: ZoomTransform) => {
      const zoomed = isZoomed(next.scale);
      if (zoomed === zoomedFlag.current) return;
      zoomedFlag.current = zoomed;
      setZoomedLocal(zoomed);
      latest.current.onZoomChange(latest.current.item.key, zoomed);
    };

    /** Show `next` now. */
    const publish = (next: ZoomTransform) => {
      transform.current = next;
      scale.setValue(next.scale);
      translateX.setValue(next.x);
      translateY.setValue(next.y);
      reportZoom(next);
    };

    const stop = () => {
      if (!animation.current) return;
      animation.current.stop();
      animation.current = null;
      // The native driver owns the values mid-flight: read where they stopped.
      scale.stopAnimation((value) => (transform.current = { ...transform.current, scale: value }));
      translateX.stopAnimation((value) => (transform.current = { ...transform.current, x: value }));
      translateY.stopAnimation((value) => (transform.current = { ...transform.current, y: value }));
    };

    /** Move to `next` with a spring, or at once under reduced motion. */
    const animateTo = (next: ZoomTransform) => {
      stop();
      if (latest.current.reducedMotion) {
        publish(next);
        return;
      }
      transform.current = next;
      reportZoom(next);
      const spring = (value: Animated.Value, toValue: number) =>
        Animated.spring(value, { toValue, tension: 90, friction: 12, useNativeDriver: shouldUseNativeDriver });
      animation.current = Animated.parallel([
        spring(scale, next.scale),
        spring(translateX, next.x),
        spring(translateY, next.y),
      ]);
      animation.current.start(({ finished }) => {
        if (finished) animation.current = null;
      });
    };

    const clearTapTimer = () => {
      if (tapTimer.current !== null) clearTimeout(tapTimer.current);
      tapTimer.current = null;
    };

    const toggleZoomAt = (focal: Point) => {
      animateTo(
        doubleTapTransform(transform.current, focal, {
          doubleTapZoom: latest.current.doubleTapZoom,
          maxZoom: latest.current.maxZoom,
          geometry: geometry(),
        }),
      );
    };

    const handleTap = (point: Point) => {
      const sample: TapSample = { time: Date.now(), x: point.x, y: point.y };
      const { zoom: zoomOn } = latest.current;
      // A browser reports a double click itself (`dblclick`), at the operating system's own interval.
      if (zoomOn && !isWeb() && isDoubleTap(lastTap.current, sample)) {
        clearTapTimer();
        lastTap.current = null;
        toggleZoomAt(centered(point));
        return;
      }
      lastTap.current = sample;
      clearTapTimer();
      const toggleChrome = () => {
        tapTimer.current = null;
        latest.current.onTap();
      };
      if (zoomOn) tapTimer.current = setTimeout(toggleChrome, DOUBLE_TAP_MS);
      else toggleChrome();
    };

    const setPinching = (pinching: boolean) => {
      if (session.pinching === pinching) return;
      session.pinching = pinching;
      latest.current.onPinchChange(latest.current.item.key, pinching);
    };

    const beginPinch = (points: Point[]) => {
      const [a, b] = points;
      session.pinch = {
        transform: transform.current,
        distance: distanceBetween(a, b),
        midpoint: centered(midpointOf(a, b)),
      };
      session.pinched = true;
      if (session.dismissing) {
        session.dismissing = false;
        latest.current.dismiss.cancel();
      }
      setPinching(true);
    };

    const endSession = () => {
      session.pinch = null;
      session.pinched = false;
      session.dismissing = false;
      session.intent = undefined;
      session.moved = false;
      setPinching(false);
      setDragging(false);
    };

    const settle = () => {
      const next = settleTransform(transform.current, options());
      if (next.scale !== transform.current.scale || next.x !== transform.current.x || next.y !== transform.current.y) {
        animateTo(next);
      }
    };

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: (event) =>
        shouldCapturePinch(activeTouches(event).length, latest.current.zoom),
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: (event) =>
        shouldCapturePinch(activeTouches(event).length, latest.current.zoom),
      onPanResponderTerminationRequest: () =>
        !shouldRefuseTermination(session.pinching, transform.current.scale, session.dismissing),

      onPanResponderGrant: (event, gesture) => {
        stop();
        session.startTime = Date.now();
        session.base = { transform: transform.current, dx: gesture.dx, dy: gesture.dy };
        session.pinch = null;
        session.pinched = false;
        session.intent = undefined;
        session.moved = false;
        setDragging(true);
        const points = activeTouches(event);
        if (latest.current.zoom && points.length >= 2) beginPinch(points);
      },

      onPanResponderMove: (event, gesture) => {
        const points = activeTouches(event);
        if (latest.current.zoom && points.length >= 2) {
          session.moved = true;
          if (!session.pinch) {
            beginPinch(points);
            return;
          }
          const [a, b] = points;
          publish(
            pinchTransform(
              session.pinch,
              { distance: distanceBetween(a, b), midpoint: centered(midpointOf(a, b)) },
              options(),
            ),
          );
          return;
        }

        if (session.pinch) {
          // Down to one finger: carry on as a pan from here.
          session.pinch = null;
          session.base = { transform: transform.current, dx: gesture.dx, dy: gesture.dy };
        }

        const dx = gesture.dx - session.base.dx;
        const dy = gesture.dy - session.base.dy;
        if (Math.abs(gesture.dx) >= 4 || Math.abs(gesture.dy) >= 4) session.moved = true;

        if (isZoomed(transform.current.scale)) {
          publish(
            clampTransform(
              { scale: transform.current.scale, x: session.base.transform.x + dx, y: session.base.transform.y + dy },
              geometry(),
            ),
          );
          return;
        }
        if (!latest.current.swipeToDismiss || Platform.OS === "web" || session.pinched) return;
        session.intent = session.intent ?? dragIntent(gesture.dx, gesture.dy);
        if (session.intent === "vertical") {
          session.dismissing = true;
          latest.current.dismiss.move(gesture.dy);
        }
      },

      onPanResponderRelease: (_event, gesture: PanResponderGestureState) => {
        const elapsed = Date.now() - session.startTime;
        const wasDismissing = session.dismissing;
        const wasTap = !session.pinched && !session.moved && isTap(gesture.dx, gesture.dy, elapsed);
        const pinched = session.pinched;
        endSession();
        if (wasDismissing) {
          latest.current.dismiss.release(gesture.dy, gesture.vy);
          return;
        }
        if (pinched) {
          settle();
          return;
        }
        if (wasTap) handleTap({ x: gesture.x0, y: gesture.y0 });
      },

      onPanResponderTerminate: () => {
        const wasDismissing = session.dismissing;
        const pinched = session.pinched;
        endSession();
        if (wasDismissing) latest.current.dismiss.cancel();
        if (pinched) settle();
      },
    });

    const commands: ZoomCommands = {
      zoomIn: () => {
        const next = stepScale(transform.current.scale, 1, latest.current.maxZoom);
        animateTo(zoomAround(transform.current, next, { x: 0, y: 0 }, geometry()));
      },
      zoomOut: () => {
        const next = stepScale(transform.current.scale, -1, latest.current.maxZoom);
        animateTo(next === 1 ? IDENTITY_TRANSFORM : zoomAround(transform.current, next, { x: 0, y: 0 }, geometry()));
      },
      reset: () => animateTo(IDENTITY_TRANSFORM),
    };

    return {
      responder,
      commands,
      natural,
      transform,
      /** Back to rest, without animation: a page that is no longer shown, or a viewport that changed. */
      rest: () => {
        stop();
        clearTapTimer();
        lastTap.current = null;
        publish(IDENTITY_TRANSFORM);
      },
      clearTapTimer,
      /** The picture decoded: bounds follow its real shape. */
      loaded: (size: Size) => {
        natural.current = size;
        if (isZoomed(transform.current.scale)) publish(clampTransform(transform.current, geometry()));
      },
      /**
       * A wheel with Ctrl or Cmd (a trackpad pinch): zoom around the cursor, continuously. Only the shown page
       * answers: a neighbor still sliding past under the cursor would otherwise be left zoomed behind its back.
       */
      wheel: (factor: number, focal: Point) => {
        if (!latest.current.active) return;
        stop();
        const next = clampScale(transform.current.scale * factor, latest.current.maxZoom);
        publish(next === 1 ? IDENTITY_TRANSFORM : zoomAround(transform.current, next, focal, geometry()));
      },
      doubleClick: (focal: Point) => {
        if (!latest.current.active) return;
        // Both clicks of the double click armed the chrome toggle (the tap path leaves doubles to the browser).
        clearTapTimer();
        lastTap.current = null;
        toggleZoomAt(focal);
      },
    };
  })[0];

  // Only the shown page is zoomable: leaving it puts it back at rest, and a changed viewport (rotation, resize)
  // would leave the old bounds wrong, so it does too.
  useEffect(() => {
    if (!active) controller.rest();
  }, [active, controller]);
  useEffect(() => {
    controller.rest();
  }, [width, height, controller]);

  // The active page answers the keyboard.
  useEffect(() => {
    if (!active || !zoom) return;
    const mine = controller.commands;
    props.commands.current = mine;
    return () => {
      if (props.commands.current === mine) props.commands.current = null;
    };
    // `props.commands` is a stable ref object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, zoom, controller]);

  useEffect(() => () => controller.clearTapTimer(), [controller]);

  // A page that unmounts while zoomed or pinching (a jump out of the render window) cannot report it later:
  // clear its entries so the pager is not left locked on return.
  useEffect(
    () => () => {
      const { item: gone, onZoomChange, onPinchChange } = latest.current;
      onZoomChange(gone.key, false);
      onPinchChange(gone.key, false);
    },
    [],
  );

  // The listeners follow `zoom` and the page's life. react-native-web's merged refs drop a ref callback's
  // return value, so they cannot be removed from the ref itself.
  const webNode = useRef<unknown>(null);
  const setWebNode = useCallback((node: unknown) => {
    webNode.current = node;
  }, []);
  useEffect(() => {
    if (!zoom || !isWeb()) return;
    return attachZoomEvents(webNode.current, { onWheelZoom: controller.wheel, onDoubleClick: controller.doubleClick });
  }, [zoom, controller]);

  const nativeAccessibility = Platform.OS !== "web";
  const described = item.alt.trim() !== "";
  const accessibilityActions = nativeAccessibility
    ? [
        { name: "increment", label: copy("media.next", "Next") },
        { name: "decrement", label: copy("media.previous", "Previous") },
        { name: "escape", label: copy("media.close", "Close") },
      ]
    : undefined;

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    switch (event.nativeEvent.actionName) {
      case "increment":
        latest.current.onStep(1);
        break;
      case "decrement":
        latest.current.onStep(-1);
        break;
      case "escape":
        latest.current.onEscape();
        break;
    }
  };

  const webCursor = zoom ? (zoomedLocal ? (dragging ? webSnap.grabbing : webSnap.grab) : webSnap.zoomIn) : null;
  const webTouch = zoom ? (zoomedLocal ? webSnap.touchZoomed : webSnap.touchRest) : null;

  return (
    <View
      ref={zoom && isWeb() ? setWebNode : undefined}
      style={[styles.page, { width, height }, webCursor, webTouch]}
      {...hiddenWhenInactive(active)}
      {...controller.responder.panHandlers}
      {...(nativeAccessibility
        ? {
            accessible: true,
            accessibilityRole: "image" as const,
            accessibilityLabel: described ? item.alt : undefined,
            accessibilityActions,
            onAccessibilityAction: handleAccessibilityAction,
          }
        : null)}
      testID={`${testID}-image-page`}
    >
      <Animated.View
        {...stateSurfaceProps()}
        style={[
          styles.fill,
          { transform: [{ translateX }, { translateY }, { scale }] },
        ]}
        testID={`${testID}-zoom`}
      >
        <Image
          source={item.source}
          alt={nativeAccessibility ? "" : item.alt}
          fill
          fit="contain"
          placeholder={item.placeholder}
          recyclingKey={item.key}
          fallback={<ImageError />}
          style={styles.clearSurface}
          onLoad={controller.loaded}
          testID={`${testID}-image`}
        />
      </Animated.View>
    </View>
  );
}
