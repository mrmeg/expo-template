import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Modal,
  ScrollView,
  // The viewer sits on black, so its status bar is always light; `StatusBar` (the component) follows the theme.
  StatusBar,
  View,
  findNodeHandle,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import type { ImageSource } from "expo-image";
import type { VideoSource } from "expo-video";
import { durations } from "../constants/motion";
import { spacing } from "../constants/spacing";
import { useMediaKeyboard } from "../hooks/useMediaKeyboard";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useWindowInsets } from "../hooks/useWindowInsets";
import { useWebDocumentScroll } from "../state/webDocumentScroll";
import { shouldUseNativeDriver } from "../lib/animations";
import { BACKDROP_FADE_FRACTION, BACKDROP_FLOOR, dismissDecision, type Size } from "../lib/mediaZoom";
import { SUPPORTED_ORIENTATIONS } from "../lib/modalOrientations";
import { useWebDocumentScrollLock } from "../lib/webDocumentScroll";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { WebStatus } from "../lib/webStatus";
import { enterElementFullscreen, exitElementFullscreen, getFullscreenElement } from "../lib/webFullscreen";
import { MediaControlButton } from "./MediaControlButton";
import { StyledText } from "./StyledText";
import { useChromeFade, useNativeScreenReader } from "./videoPlayback";
import { stateSurfaceProps } from "../lib/stateSurface";
import { type ZoomCommands, styles, webSnap, copy, isWeb, type DismissDrag } from "../internal/mediaViewer/shared";
import { ImagePage } from "../internal/mediaViewer/ImagePage";
import { VideoPage } from "../internal/mediaViewer/VideoPage";

/** One thing the viewer shows. `key` must be unique and stable: it identifies the item across re-renders and deletions. */
export type MediaViewerItem =
  | {
      type: "image";
      key: string;
      source: ImageSource | string | number;
      /** Describes the picture to assistive technology. Pass `""` for a decorative one. */
      alt: string;
      title?: string;
      /** A blurhash, thumbhash or low-resolution URL shown while the picture loads. */
      placeholder?: string;
    }
  | {
      type: "video";
      key: string;
      source: VideoSource;
      title?: string;
      /** Shown on the page until the video plays, and on the page while it is off screen. */
      poster?: ImageSource | string | number;
    };

export interface MediaViewerProps {
  /** What to page through. Build it from your whole list, so swiping spans the library. An empty list renders nothing. */
  items: MediaViewerItem[];
  visible: boolean;
  /** Close button, Esc, Android back, or a swipe down. */
  onClose(): void;
  /** The shown item, when you control it. Clamped to the list. Pair it with `onIndexChange`. */
  index?: number;
  /** The item to open on, when the viewer keeps its own position. Read once per open. @default 0 */
  initialIndex?: number;
  /** Called with the new index when the user pages, and when a change to `items` moves the shown item. */
  onIndexChange?(index: number): void;
  /** Who draws a video page's controls: the kit's (`"custom"`) or the platform's. @default "custom" */
  videoControls?: "custom" | "native";
  /**
   * Start a video page playing as soon as it is shown: the one the viewer opens on and each one paged to,
   * as a photo library does. A browser that blocks unmuted autoplay leaves the page paused with its play button
   * (expo-video's web player logs the rejected `play()`); no error state is shown. @default false
   */
  autoPlay?: boolean;
  /** Pinch, double-tap, wheel and keyboard zoom on images. @default true */
  zoom?: boolean;
  /** Largest zoom, as a multiple of the contain-fit size. @default 4 */
  maxZoom?: number;
  /** The scale a double tap or double click zooms to. @default 2.5 */
  doubleTapZoom?: number;
  /** Drag a page down (or up) to close, on a touch screen. @default true */
  swipeToDismiss?: boolean;
  testID?: string;
}
/** How many pages each side of the shown one are mounted: the rest are empty slots, so a long list stays light. */
const PAGE_WINDOW = 1;
/** Wait for scrolling to go quiet this long (ms) before reading the page on web, which has no momentum events. */
const WEB_SETTLE_MS = 120;
const DEFAULT_MAX_ZOOM = 4;
const DEFAULT_DOUBLE_TAP_ZOOM = 2.5;

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  const whole = Number.isFinite(index) ? Math.trunc(index) : 0;
  return Math.min(count - 1, Math.max(0, whole));
}

/** One drag shared by every page: the list container's `translateY`, and the backdrop fading with it. */
function useDismissDrag(
  dragY: Animated.Value,
  height: number,
  reducedMotion: boolean,
  onDismiss: () => void,
): DismissDrag {
  const latest = useRef({ height, reducedMotion, onDismiss });
  latest.current = { height, reducedMotion, onDismiss };

  return useMemo<DismissDrag>(() => {
    const restore = () => {
      if (latest.current.reducedMotion) {
        dragY.setValue(0);
        return;
      }
      Animated.spring(dragY, { toValue: 0, tension: 65, friction: 11, useNativeDriver: shouldUseNativeDriver }).start();
    };
    return {
      move: (dy) => dragY.setValue(dy),
      release: (dy, vy) => {
        if (dismissDecision(dy, vy) === "restore") {
          restore();
          return;
        }
        const { height: pageHeight, reducedMotion: reduced, onDismiss: dismiss } = latest.current;
        if (reduced) {
          dismiss();
          dragY.setValue(0);
          return;
        }
        Animated.timing(dragY, {
          toValue: (dy || vy) < 0 ? -pageHeight : pageHeight,
          duration: durations.fast,
          useNativeDriver: shouldUseNativeDriver,
        }).start(() => {
          latest.current.onDismiss();
          dragY.setValue(0);
        });
      },
      cancel: restore,
    };
  }, [dragY]);
}

// ============================================================================
// The viewer
// ============================================================================

/**
 * MediaViewer
 *
 * A full-screen lightbox for a list of images and videos, on iOS, Android and
 * web. Import it from `@mrmeg/expo-ui/components/MediaViewer`; it is not in the
 * barrel, and needs the optional `expo-image` and `expo-video` peers.
 *
 * Build `items` from your whole list, so swiping spans the library, and open
 * it at the tapped one:
 *
 * ```tsx
 * const [open, setOpen] = useState<number | null>(null);
 * const items = media.map((m) =>
 *   m.kind === "video"
 *     ? { type: "video", key: m.id, source: m.url, poster: m.thumbnail, title: m.name }
 *     : { type: "image", key: m.id, source: m.url, alt: m.description, title: m.name },
 * );
 * <MediaViewer items={items} visible={open !== null} initialIndex={open ?? 0} onClose={() => setOpen(null)} />
 * ```
 *
 * - **Position.** Uncontrolled by default (`initialIndex`, read once per
 *   open); pass `index` and `onIndexChange` to control it. An index past the
 *   list is clamped. When `items` changes while open, the viewer stays on the
 *   same `key` if it is still there (an item was deleted elsewhere), else it
 *   clamps, and `onIndexChange` reports the move.
 * - **Paging.** Swipe, arrow keys, or the edge buttons (always on web; on
 *   native only while a screen reader is on). Only the shown page mounts a
 *   `Video`; the others show their poster and a play glyph, so paging away
 *   stops playback.
 * - **Zoom** (images). Pinch, double-tap, `Ctrl`/`Cmd` + wheel (a trackpad
 *   pinch on Chrome, Edge and Firefox) around the cursor, double-click, and
 *   `+` `-` `0`, up to `maxZoom`. One finger or the mouse pans a zoomed image,
 *   never past its edge. Paging is off while zoomed, and a page change resets
 *   zoom. A tap toggles the chrome.
 * - **Video.** The top bar follows the video's custom controls: both fade
 *   3 s into playback, a tap on the video hides or shows both, and a pause or
 *   the end brings them back. With `videoControls="native"` the bar stays.
 * - **Close.** The close button, Esc (it leaves zoom first), Android back, or
 *   on a touch screen a swipe down, which fades the backdrop with the drag.
 * - **Web keys.** ←/→ page, `+`/`=`/`-`/`0` zoom, `F` full screen. A custom
 *   video that has focus keeps its own ←/→ for seeking.
 * - **Accessibility.** The close button is focused on open, each page change
 *   is announced as "title, 2 of 5", the root is a modal view, image pages
 *   carry `alt`, and on native an image page offers `increment`, `decrement`
 *   and `escape`.
 *
 * Copy goes through `translateText`: `media.close`, `media.counter` (with
 * `n` and `total`), `media.previous`, `media.next`, `media.imageError`.
 */
export function MediaViewer(props: MediaViewerProps) {
  const { items, visible, onClose } = props;
  const reducedMotion = useReducedMotion();
  const closeRequest = useRef<(() => void) | null>(null);
  // react-native-web's Modal covers the viewport but leaves the page under it
  // scrollable; with document scrolling on, hold the page still while open.
  useWebDocumentScrollLock(useWebDocumentScroll() && visible && items.length > 0);

  if (items.length === 0) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? "none" : "fade"}
      statusBarTranslucent
      supportedOrientations={SUPPORTED_ORIENTATIONS}
      onRequestClose={() => (closeRequest.current ?? onClose)()}
    >
      {visible ? <ViewerBody {...props} closeRequestRef={closeRequest} /> : null}
    </Modal>
  );
}

interface ViewerBodyProps extends Omit<MediaViewerProps, "visible"> {
  /** The body tells the `Modal` what a close request (Android back, web Esc) means right now. */
  closeRequestRef: React.RefObject<(() => void) | null>;
}

function toggleKey(set: ReadonlySet<string>, key: string, on: boolean): ReadonlySet<string> {
  if (set.has(key) === on) return set;
  const next = new Set(set);
  if (on) next.add(key);
  else next.delete(key);
  return next;
}

function ViewerBody({
  items,
  onClose,
  index,
  initialIndex = 0,
  onIndexChange,
  videoControls = "custom",
  autoPlay = false,
  zoom = true,
  maxZoom = DEFAULT_MAX_ZOOM,
  doubleTapZoom = DEFAULT_DOUBLE_TAP_ZOOM,
  swipeToDismiss = true,
  testID = "media-viewer",
  closeRequestRef,
}: ViewerBodyProps) {
  const reducedMotion = useReducedMotion();
  const insets = useWindowInsets();
  const count = items.length;
  const controlled = index !== undefined;

  // --- Measurement ------------------------------------------------------------
  // The root's own layout, not the window's: it follows rotation and a resized browser window.
  const [size, setSize] = useState<Size | null>(null);
  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
    if (!(nextWidth > 0 && nextHeight > 0)) return;
    setSize((current) =>
      current && Math.abs(current.width - nextWidth) < 0.5 && Math.abs(current.height - nextHeight) < 0.5
        ? current
        : { width: nextWidth, height: nextHeight },
    );
  }, []);
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;

  // --- Position ---------------------------------------------------------------
  // Uncontrolled position is remembered by key as well as index, so an item deleted elsewhere
  // does not move the viewer onto its neighbor: the same key wins when it is still there.
  const [nav, setNav] = useState(() => {
    const first = clampIndex(index ?? initialIndex, count);
    return { index: first, key: items[first].key };
  });
  const keyedIndex = controlled ? -1 : items.findIndex((item) => item.key === nav.key);
  const activeIndex =
    index !== undefined ? clampIndex(index, count) : keyedIndex >= 0 ? keyedIndex : clampIndex(nav.index, count);
  const activeItem = items[activeIndex];
  if (!controlled && (nav.index !== activeIndex || nav.key !== activeItem.key)) {
    setNav({ index: activeIndex, key: activeItem.key });
  }

  const latest = useRef({ items, count, controlled, onIndexChange, onClose, width });
  latest.current = { items, count, controlled, onIndexChange, onClose, width };
  const activeRef = useRef(activeIndex);
  activeRef.current = activeIndex;
  // What the parent was last told, so a move it caused itself is not reported back to it.
  const reported = useRef(index ?? activeIndex);
  useEffect(() => {
    if (reported.current === activeIndex) return;
    reported.current = activeIndex;
    if (index === undefined || activeIndex !== index) onIndexChange?.(activeIndex);
  });

  const commitIndex = useCallback((next: number) => {
    const { count: total, items: list, controlled: isControlled, onIndexChange: notify } = latest.current;
    const clamped = clampIndex(next, total);
    if (clamped === activeRef.current) return;
    activeRef.current = clamped;
    reported.current = clamped;
    if (!isControlled) setNav({ index: clamped, key: list[clamped].key });
    notify?.(clamped);
  }, []);

  // --- Paging -----------------------------------------------------------------
  // A horizontal `ScrollView` with one slot per item and only the shown page and its neighbors mounted. Not a
  // `FlatList`: on web its window stopped following the scroll after a quick run of arrow keys, leaving the shown
  // page blank until the next scroll. Mounting by the shown index is deterministic.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** The page the scroller is showing, as far as the viewer knows: scrolling it, or the last programmatic scroll. */
  const pagePosition = useRef(activeIndex);
  const lastWidth = useRef<number | null>(null);
  const animateNext = useRef(false);
  /** iOS places the first layout from this; Android and web do it in the effect below. */
  const initialOffset = useRef<number | null>(null);
  if (initialOffset.current === null && width > 0) initialOffset.current = activeIndex * width;

  const goTo = useCallback(
    (next: number) => {
      animateNext.current = true;
      commitIndex(next);
    },
    [commitIndex],
  );

  // The first layout goes to the shown page. After that, a move the scroller did not make itself (a button, a
  // key, `index`, a changed `items`) scrolls it there; so does a new width (rotation), which keeps the current
  // page under the new page size.
  useEffect(() => {
    if (width <= 0) return;
    const first = lastWidth.current === null;
    const widthChanged = !first && lastWidth.current !== width;
    lastWidth.current = width;
    if (!first && !widthChanged && pagePosition.current === activeIndex) return;
    const animated = !first && animateNext.current && !reducedMotion && !widthChanged;
    animateNext.current = false;
    pagePosition.current = activeIndex;
    scrollRef.current?.scrollTo({ x: activeIndex * width, animated });
  }, [activeIndex, width, reducedMotion]);

  const settle = useCallback(
    (offsetX: number) => {
      const pageWidth = latest.current.width;
      if (!(pageWidth > 0)) return;
      const next = clampIndex(Math.round(offsetX / pageWidth), latest.current.count);
      pagePosition.current = next;
      commitIndex(next);
    },
    [commitIndex],
  );

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => settle(event.nativeEvent.contentOffset.x),
    [settle],
  );
  // A drag that lets go with the content at rest is not followed by momentum.
  const handleScrollEndDrag = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (Math.abs(event.nativeEvent.velocity?.x ?? 0) > 0.01) return;
      settle(event.nativeEvent.contentOffset.x);
    },
    [settle],
  );
  // react-native-web emits no momentum events: read the page once scrolling goes quiet.
  const webTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleWebScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      if (webTimer.current !== null) clearTimeout(webTimer.current);
      webTimer.current = setTimeout(() => {
        webTimer.current = null;
        settle(offsetX);
      }, WEB_SETTLE_MS);
    },
    [settle],
  );
  useEffect(
    () => () => {
      if (webTimer.current !== null) clearTimeout(webTimer.current);
    },
    [],
  );

  // --- Zoom, pinch and drag state ------------------------------------------------
  const [zoomedKeys, setZoomedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [pinchingKeys, setPinchingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const handleZoomChange = useCallback(
    (key: string, zoomed: boolean) => setZoomedKeys((current) => toggleKey(current, key, zoomed)),
    [],
  );
  const handlePinchChange = useCallback(
    (key: string, pinching: boolean) => setPinchingKeys((current) => toggleKey(current, key, pinching)),
    [],
  );
  const zoomed = zoomedKeys.has(activeItem.key);
  const pinching = pinchingKeys.has(activeItem.key);
  const zoomedRef = useRef(zoomed);
  zoomedRef.current = zoomed;
  const commands = useRef<ZoomCommands | null>(null);

  const dragY = useAnimatedValue(0);
  const dismiss = useDismissDrag(dragY, height, reducedMotion, onClose);
  const fadeRange = Math.max(height * BACKDROP_FADE_FRACTION, 1);
  const backdropOpacity = useMemo(
    () =>
      dragY.interpolate({
        inputRange: [-fadeRange, 0, fadeRange],
        outputRange: [BACKDROP_FLOOR, 1, BACKDROP_FLOOR],
        extrapolate: "clamp",
      }),
    [dragY, fadeRange],
  );

  // --- Chrome -----------------------------------------------------------------
  const [chromeVisible, setChromeVisible] = useState(true);
  const toggleChrome = useCallback(() => setChromeVisible((visible) => !visible), []);
  const screenReader = useNativeScreenReader();

  // A video page's top bar follows the video's own controls: both fade while it plays and a tap toggles
  // both. The platform's controls report nothing, so with those the bar stays. Keyed by item, so a page
  // just swiped to starts with its bar up, before its `Video` has mounted and reported.
  const [videoChrome, setVideoChrome] = useState<{ key: string; shown: boolean } | null>(null);
  const activeKey = activeItem.key;
  const handleVideoChrome = useCallback((shown: boolean) => setVideoChrome({ key: activeKey, shown }), [activeKey]);
  const videoChromeShown = videoControls !== "custom" || videoChrome?.key !== activeKey || videoChrome.shown;
  // A screen reader keeps everything.
  const chromeShown = (activeItem.type === "video" ? videoChromeShown : chromeVisible) || screenReader;
  const chromeOpacity = useAnimatedValue(1);
  useChromeFade(chromeOpacity, chromeShown, reducedMotion);

  // --- Closing ----------------------------------------------------------------
  // react-native-web's `Modal` closes on the document's Esc `keyup`, so Esc has exactly one path on web:
  // here. It leaves zoom first and closes the second time. Android back closes at once.
  closeRequestRef.current = isWeb()
    ? () => {
        if (zoomedRef.current) commands.current?.reset();
        else onClose();
      }
    : onClose;
  useEffect(
    () => () => {
      closeRequestRef.current = null;
    },
    [closeRequestRef],
  );

  // --- Keyboard (web) ---------------------------------------------------------
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const toggleFullscreen = useCallback(() => {
    const node = rootRef.current;
    if (getFullscreenElement() === node) void exitElementFullscreen();
    else void enterElementFullscreen(node);
  }, []);
  useEffect(() => {
    if (!isWeb()) return;
    const node = rootRef.current;
    return () => {
      // The viewer going away must not leave the browser fullscreen on nothing.
      if (node && getFullscreenElement() === node) void exitElementFullscreen();
    };
  }, []);

  const keyboard = useMediaKeyboard({
    previous: count > 1 ? () => goTo(activeRef.current - 1) : undefined,
    next: count > 1 ? () => goTo(activeRef.current + 1) : undefined,
    zoomIn: zoom ? () => commands.current?.zoomIn() : undefined,
    zoomOut: zoom ? () => commands.current?.zoomOut() : undefined,
    zoomReset: zoom ? () => commands.current?.reset() : undefined,
    toggleFullscreen: isWeb() ? toggleFullscreen : undefined,
  });

  // --- Accessibility ------------------------------------------------------------
  const closeRef = useRef<unknown>(null);
  useEffect(() => {
    if (isWeb()) {
      (closeRef.current as { focus?: () => void } | null)?.focus?.();
      return;
    }
    const timer = setTimeout(() => {
      const handle = findNodeHandle(closeRef.current as Parameters<typeof findNodeHandle>[0]);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const counter = copy("media.counter", `${activeIndex + 1} of ${count}`, { n: activeIndex + 1, total: count });
  const announcement = activeItem.title ? `${activeItem.title}, ${counter}` : counter;
  const announced = useRef(activeIndex);
  useEffect(() => {
    if (announced.current === activeIndex) return;
    announced.current = activeIndex;
    AccessibilityInfo.announceForAccessibility(announcement);
  }, [activeIndex, announcement]);
  // The same on web, where that call is empty: `WebStatus` stays blank until the first move.
  const [openedAt] = useState(activeIndex);
  const [moved, setMoved] = useState(false);
  if (!moved && activeIndex !== openedAt) setMoved(true);

  const handleStep = useCallback((direction: 1 | -1) => goTo(activeRef.current + direction), [goTo]);
  const handleEscape = useCallback(() => latest.current.onClose(), []);

  // --- Pages ------------------------------------------------------------------
  const renderPage = (item: MediaViewerItem, pageIndex: number) => {
    const common = {
      width,
      height,
      active: pageIndex === activeIndex,
      swipeToDismiss,
      dismiss,
      reducedMotion,
      testID,
    };
    return item.type === "image" ? (
      <ImagePage
        {...common}
        item={item}
        zoom={zoom}
        maxZoom={maxZoom}
        doubleTapZoom={doubleTapZoom}
        commands={commands}
        onZoomChange={handleZoomChange}
        onPinchChange={handlePinchChange}
        onTap={toggleChrome}
        onStep={handleStep}
        onEscape={handleEscape}
      />
    ) : (
      <VideoPage
        {...common}
        item={item}
        videoControls={videoControls}
        autoPlay={autoPlay}
        onControlsVisibilityChange={videoControls === "custom" ? handleVideoChrome : undefined}
      />
    );
  };

  const webScroll = isWeb();
  const showArrows = count > 1 && (isWeb() || screenReader);
  const hiddenWhenChromeHidden = chromeShown
    ? null
    : ({ importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const);
  // Spread so the ref reaches the button's `Pressable` (React 19 passes `ref` as a prop; the button forwards its rest props).
  const closeRefProps = { ref: closeRef } as unknown as object;

  return (
    <View
      ref={rootRef}
      style={styles.root}
      onLayout={handleLayout}
      accessibilityViewIsModal
      onAccessibilityEscape={handleEscape}
      {...keyboard}
      testID={testID}
    >
      <StatusBar barStyle="light-content" />
      <WebStatus>{moved ? announcement : null}</WebStatus>
      <Animated.View {...stateSurfaceProps()} style={[styles.fill, styles.backdrop, styles.passive, { opacity: backdropOpacity }]} />

      {size ? (
        <Animated.View {...stateSurfaceProps()} style={[styles.fill, { transform: [{ translateY: dragY }] }]}>
          <ScrollView
            ref={scrollRef}
            testID={`${testID}-list`}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            overScrollMode="never"
            contentOffset={{ x: initialOffset.current ?? 0, y: 0 }}
            scrollEnabled={!zoomed && !pinching}
            {...(webScroll
              ? { scrollEventThrottle: 16, onScroll: handleWebScroll }
              : { onMomentumScrollEnd: handleMomentumEnd, onScrollEndDrag: handleScrollEndDrag })}
          >
            {items.map((item, pageIndex) => (
              <View
                key={item.key}
                style={[{ width, height }, isWeb() && webSnap.slot]}
                testID={`${testID}-slot-${pageIndex}`}
              >
                {Math.abs(pageIndex - activeIndex) <= PAGE_WINDOW ? renderPage(item, pageIndex) : null}
              </View>
            ))}
          </ScrollView>
        </Animated.View>
      ) : null}

      <Animated.View
        {...stateSurfaceProps()}
        {...hiddenWhenChromeHidden}
        style={[styles.fill, chromeShown ? styles.boxNone : styles.passive, { opacity: chromeOpacity }]}
        testID={`${testID}-chrome`}
      >
        <View
          style={[
            styles.topBar,
            { paddingTop: insets.top + spacing.xs, paddingLeft: insets.left + spacing.sm, paddingRight: insets.right + spacing.sm },
          ]}
          testID={`${testID}-top-bar`}
        >
          <View style={styles.slot}>
            <MediaControlButton
              {...closeRefProps}
              icon="x"
              accessibilityLabel={copy("media.close", "Close")}
              onPress={onClose}
              testID={`${testID}-close`}
            />
          </View>
          <View style={styles.grow}>
            {activeItem.title ? (
              <StyledText semantic="label" numberOfLines={1} selectable={false} style={styles.onDark} testID={`${testID}-title`}>
                {activeItem.title}
              </StyledText>
            ) : null}
          </View>
          {count > 1 ? (
            <StyledText semantic="caption" selectable={false} style={styles.counter} testID={`${testID}-counter`}>
              {counter}
            </StyledText>
          ) : null}
        </View>

        {showArrows && activeIndex > 0 ? (
          <View style={[styles.edge, styles.boxNone, { left: insets.left + spacing.sm }]}>
            <MediaControlButton
              icon="chevron-left"
              accessibilityLabel={copy("media.previous", "Previous")}
              onPress={() => goTo(activeIndex - 1)}
              testID={`${testID}-previous`}
            />
          </View>
        ) : null}
        {showArrows && activeIndex < count - 1 ? (
          <View style={[styles.edge, styles.boxNone, { right: insets.right + spacing.sm }]}>
            <MediaControlButton
              icon="chevron-right"
              accessibilityLabel={copy("media.next", "Next")}
              onPress={() => goTo(activeIndex + 1)}
              testID={`${testID}-next`}
            />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}
