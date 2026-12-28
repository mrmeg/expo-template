import { TextClassContext, TextColorContext } from "./StyledText.context";
import { useTheme } from "../hooks/useTheme";
import { useOverlayEdge } from "../hooks/useOverlayEdge";
import { useOverlayInsets } from "../hooks/useOverlayInsets";
import { spacing } from "../constants/spacing";
import { durations, easings } from "../constants/motion";
import { useScalePress } from "../hooks/useScalePress";
import { usePresence } from "../hooks/usePresence";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useFloatingOverlay } from "../lib/floatingOverlayRegistry";
import { MotionView, type MotionStyle } from "../lib/MotionView";
import { isTypingInside, keepMovedFocus } from "../lib/typingFocus";
import { getTabbableElements } from "../lib/webModalFocus";
import { resolvePopoverPlacement } from "../lib/popoverPlacement";
import { WebDocumentScrollOff } from "../state/webDocumentScroll";
import { useBottomSheetPortalContainer } from "./bottomSheetPortal";
import * as PopoverPrimitive from "./overlayPrimitives/popover";
import * as React from "react";
import {
  Animated,
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  ViewProps,
  type ViewStyle,
} from "react-native";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
import { palette } from "../constants/colors";

// The overlay layer covers the screen but must not swallow touches around the
// content; a style, not the deprecated `pointerEvents` prop (web warns and
// lazily loads its warning module mid-render). While the popover animates out,
// nothing in it takes touches (`inert`), so the screen underneath does.
const styles = /*#__PURE__*/ StyleSheet.create({
  passThrough: { pointerEvents: "box-none" },
  inert: { pointerEvents: "none" },
  // Keeps the fading layer above a sheet panel (`z-index: 1`) inside a `<dialog>`.
  webLayer: { zIndex: 50 },
});

/**
 * Popover Trigger Component
 * The element that triggers the popover to open/close. Its ref exposes
 * `open()` / `close()` for driving the popover from outside.
 */
type PopoverTriggerProps = PopoverPrimitive.TriggerProps &
  React.RefAttributes<PopoverPrimitive.TriggerRef>;

/** What a `PopoverTrigger` ref holds: the pressable plus `open()` / `close()`. */
type PopoverTriggerRef = PopoverPrimitive.TriggerRef;

function PopoverTrigger({ disabled, ...props }: PopoverTriggerProps) {
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!disabled,
    scaleTo: 0.97,
    haptic: false,
    reducedMotionOpacity: true,
  });

  return (
    <Animated.View style={scaleStyle}>
      <PopoverPrimitive.Trigger
        disabled={disabled}
        {...props}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
      />
    </Animated.View>
  );
}

/**
 * FullWindowOverlay wrapper - uses native overlay on iOS for proper z-index handling
 * On Android/Web, uses Fragment to avoid unnecessary nesting
 */
const FullWindowOverlay = Platform.OS === "ios" ? RNFullWindowOverlay : React.Fragment;

interface PopoverContentProps extends PopoverPrimitive.ContentProps {
  /**
   * Optional portal host name for custom portal mounting
   */
  portalHost?: string;
  /**
   * Scroll the children once they outgrow the room on the popover's side
   * (default). Pass `false` for content that brings its own list: a `FlatList`
   * inside a vertical ScrollView warns. The height cap still applies, but the
   * popover can no longer measure its full height, so it stays on `side`.
   */
  scrollable?: boolean;
}

/**
 * Radix measures the viewport room on web and exposes it on the content
 * element; the primitive's web Content applies no size cap of its own.
 */
const WEB_PLACEMENT_STYLE = {
  maxWidth: "var(--radix-popover-content-available-width)",
  maxHeight: "var(--radix-popover-content-available-height)",
} as unknown as ViewStyle;

const claimNoTouch = () => false;

/**
 * Web: moves the focus for a Tab from the trigger's last control into the
 * panel, or a Shift+Tab from the panel's first control back, unless a control
 * has already taken the key.
 */
function moveTab(
  typing: { trigger: HTMLElement; content: HTMLElement } | null,
  event: Pick<
    KeyboardEvent,
    "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey" | "defaultPrevented" | "preventDefault"
  >,
) {
  if (!typing || event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.defaultPrevented) return;
  const lastInTrigger = getTabbableElements(typing.trigger).at(-1);
  const firstInContent = getTabbableElements(typing.content)[0];
  const [from, to] = event.shiftKey ? [firstInContent, lastInTrigger] : [lastInTrigger, firstInContent];
  if (!from || !to || from !== document.activeElement) return;
  event.preventDefault();
  to.focus();
}

/**
 * Popover Content Component
 * The content that appears in the popover overlay. `side` is a preference: on
 * native the popover opens on the other side when the content does not fit
 * and there is more room there, caps its height to the room, and scrolls.
 * A `style` merges over the themed surface; `insets` default to the safe area, at least 8 pt a side.
 *
 * Fades in and out (and the card scales from 0.98): the portal, overlay and
 * content are force-mounted and rendered while `usePresence` keeps them, and
 * the fading layer's own transition-end unmounts them.
 *
 * Web: focus moves into the popover as it opens, unless the user is typing in
 * a text field inside its trigger: Tab then goes from the field into the
 * popover. For a field elsewhere, call
 * `event.preventDefault()` in `onOpenAutoFocus`.
 */
function PopoverContent({
  portalHost,
  insets,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: PopoverContentProps) {
  const { theme, getContrastingColor } = useTheme();
  const overlayInsets = useOverlayInsets();
  const { open, onOpenChange } = PopoverPrimitive.useRootContext();
  const reduceMotion = useReducedMotion();
  const { mounted, shown, onTransitionEnd } = usePresence(open, reduceMotion ? 0 : durations.fast);
  useFloatingOverlay(open, () => onOpenChange(false));
  const sheetContainer = useBottomSheetPortalContainer();
  const isWeb = Platform.OS === "web";
  const typing = React.useRef<{ trigger: HTMLElement; content: HTMLElement } | null>(null);

  // Web: the panel is at the end of the document, so from a field that kept the
  // focus Tab went to the page behind it, which closes the panel. Tab goes from
  // the field into the panel instead, and Shift+Tab from its start back.
  React.useEffect(() => {
    if (!isWeb || !open || typeof document === "undefined") return;
    let path: EventTarget[] = [];
    const stopWaiting = () => {
      for (const node of path) node.removeEventListener("keydown", onEnd as EventListener);
      path = [];
    };
    // The controls handle the key first and can keep it with `preventDefault()`.
    // A listener on `document` alone would miss it, since react-native-web's
    // `TextInput` stops the event: so this waits on every node of its path for
    // the one where it ends.
    const onEnd = (event: KeyboardEvent) => {
      if (!event.cancelBubble && event.currentTarget !== window) return;
      stopWaiting();
      moveTab(typing.current, event);
    };
    const onStart = (event: KeyboardEvent) => {
      stopWaiting();
      if (!typing.current || event.key !== "Tab") return;
      path = event.composedPath();
      for (const node of path) node.addEventListener("keydown", onEnd as EventListener);
    };
    document.addEventListener("keydown", onStart, true);
    return () => {
      stopWaiting();
      document.removeEventListener("keydown", onStart, true);
    };
  }, [isWeb, open]);

  if (!mounted) {
    return null;
  }

  // Calculate text color for popover content based on background
  const textColor = getContrastingColor(
    theme.colors.popover,
    palette.white,
    palette.black
  );

  // Enter over `normal`, exit over `fast`; `transitionProperty` is declared for
  // the views' whole life (Reanimated ignores one first declared with the
  // value change), and reduce motion drops the duration.
  const transition: MotionStyle = reduceMotion
    ? {}
    : {
      transitionDuration: shown ? `${durations.normal}ms` : `${durations.fast}ms`,
      transitionTimingFunction: shown ? easings.enter : easings.exit,
    };
  const layerMotion: MotionStyle = { opacity: shown ? 1 : 0, transitionProperty: "opacity", ...transition };
  const cardMotion: MotionStyle = {
    transform: [{ scale: shown ? 1 : 0.98 }],
    transitionProperty: "transform",
    ...transition,
  };

  // Web: Radix moves focus into the popover as it opens and to the trigger as
  // it closes. When the trigger holds a text field the user is typing in (a
  // search field over its results), either would take the rest of the word, so
  // the field keeps the focus. The caller's own handler runs first.
  const webFocus = isWeb
    ? {
      onOpenAutoFocus: (event: Event) => {
        onOpenAutoFocus?.(event);
        const content = event.currentTarget as Element;
        const controls = [...content.ownerDocument.querySelectorAll(`[aria-controls="${content.id}"]`)];
        const trigger = controls.find(isTypingInside);
        typing.current = null;
        // A caller that kept the focus itself also decides where Tab goes.
        if (!trigger || event.defaultPrevented) return;
        event.preventDefault();
        typing.current = { trigger: trigger as HTMLElement, content: content as HTMLElement };
      },
      onCloseAutoFocus: (event: Event) => {
        onCloseAutoFocus?.(event);
        keepMovedFocus(event);
      },
      // After the panel's controls and before Radix, which answers Shift+Tab on
      // the first of them by going to the last.
      onKeyDown: (event: Parameters<NonNullable<ViewProps["onKeyDown"]>>[0]) => {
        props.onKeyDown?.(event);
        // React Native's type; on web it is React DOM's keyboard event.
        moveTab(typing.current, event as unknown as React.KeyboardEvent);
      },
    }
    : null;

  const card = (
    /*
      The primitive Content is `position: absolute` against the screen, so an
      unsized fade wrapper lays out at zero size and the card sits outside its
      parent's bounds. Android dispatches ACTION_DOWN and accessibility only to
      children inside their parent's bounds, so native controls (a `Switch`)
      inside the popover ignored taps and the content was missing from the
      accessibility tree. Fill the overlay; `box-none` keeps tap-away working.
      Not collapsable: without this the wrapper sometimes stayed at opacity 0
      on iOS once the card relaid out (a flip or a new cap), leaving an
      invisible popover. While closing it is `none`: on iOS it sits in
      `FullWindowOverlay` above the app, and a fading card must not take the
      tap meant for the screen underneath.
    */
    <MotionView
      style={[
        StyleSheet.absoluteFill,
        open ? styles.passThrough : styles.inert,
        isWeb && styles.webLayer,
        layerMotion,
      ]}
      collapsable={false}
      onTransitionEnd={onTransitionEnd}
    >
      <TextColorContext.Provider value={textColor}>
        <TextClassContext.Provider value="">
          {/* Outside the primitive Content, whose `asChild` slots its direct child. */}
          <WebDocumentScrollOff>
            <PopoverCard insets={insets ?? overlayInsets} motionStyle={cardMotion} {...props} {...webFocus} />
          </WebDocumentScrollOff>
        </TextClassContext.Provider>
      </TextColorContext.Provider>
    </MotionView>
  );

  return (
    <PopoverPrimitive.Portal
      forceMount
      hostName={portalHost}
      {...(isWeb && sheetContainer ? { container: sheetContainer } : null)}
    >
      <FullWindowOverlay>
        {Platform.OS === "web" ? (
          // Radix dismisses outside presses on web; the Overlay is inert there,
          // and carries `zIndex: 50` so RNW's default `z-index: 0` on Pressable
          // does not trap the popover behind a sheet panel (`z-index: 1`).
          <PopoverPrimitive.Overlay forceMount style={styles.webLayer}>{card}</PopoverPrimitive.Overlay>
        ) : (
          /*
            Native: the Overlay sits behind the card instead of around it. Around
            it, the Content had to claim the JS responder so presses inside did
            not reach the Overlay and close the popover, and iOS will not drag a
            ScrollView while an ancestor is the JS responder
            (RCTScrollViewComponentView _shouldDisableScrollInteraction), so
            nothing inside the popover could scroll.

            It closes through `onOpenChange` alone. Its own `closeOnPress`
            clears the trigger position and content layout first, and the
            primitive Portal renders nothing without a trigger position, so the
            popover vanished instead of animating out. The position stays until
            the next open measures the trigger again; the Content's unmount
            clears the layout. While closing it takes no touches, or a tap
            would reach it instead of the screen.
          */
          <>
            <PopoverPrimitive.Overlay
              forceMount
              closeOnPress={false}
              onPress={() => onOpenChange(false)}
              style={[StyleSheet.absoluteFill, !open && styles.inert]}
            />
            {card}
          </>
        )}
      </FullWindowOverlay>
    </PopoverPrimitive.Portal>
  );
}

type PopoverCardProps = Omit<PopoverContentProps, "portalHost"> & {
  /** The card's scale transition; applied unless the caller passes `asChild`. */
  motionStyle: MotionStyle;
};

/**
 * The positioned card. Rendered inside the portal, so it mounts on open and
 * its measurements start fresh every time.
 *
 * The primitive Content renders through `asChild` onto a `MotionView`, so the
 * card itself is the view that scales (around its own center) while the
 * primitive still positions and measures it. Only `transform` transitions on
 * it: the primitive's hidden-until-measured opacity and the first-frame hide
 * below stay immediate. A caller's own `asChild` child is the card instead,
 * and does not scale.
 */
function PopoverCard({
  side,
  align = "center",
  sideOffset = 4,
  insets,
  avoidCollisions = true,
  scrollable = true,
  style,
  children,
  testID,
  motionStyle,
  ...props
}: PopoverCardProps) {
  const { theme } = useTheme();
  const overlayEdge = useOverlayEdge();
  const { triggerPosition, contentLayout } = PopoverPrimitive.useRootContext();
  const [scrollFrameHeight, setScrollFrameHeight] = React.useState<number>();
  const [scrollContentHeight, setScrollContentHeight] = React.useState<number>();

  const isWeb = Platform.OS === "web";
  const wrapsInScroll = scrollable && !props.asChild;
  // The card's own chrome (padding, border) plus the uncapped scroll content.
  const naturalHeight =
    wrapsInScroll &&
    contentLayout &&
    scrollFrameHeight !== undefined &&
    scrollContentHeight !== undefined
      ? contentLayout.height - scrollFrameHeight + scrollContentHeight
      : undefined;

  let placementSide = side;
  let placementStyle: ViewStyle = WEB_PLACEMENT_STYLE;
  if (!isWeb) {
    const placement = resolvePopoverPlacement({
      side,
      sideOffset,
      trigger: triggerPosition ?? null,
      screenHeight: Dimensions.get("screen").height,
      insets: insets ?? {},
      naturalHeight,
      avoidCollisions,
    });
    placementSide = placement.side;
    // Hide the first measured frame while it may still flip. The key is
    // omitted otherwise, so the primitive's hidden-until-measured style holds.
    const mayStillFlip =
      wrapsInScroll && avoidCollisions && !!triggerPosition && naturalHeight === undefined;
    placementStyle = {
      ...(placement.maxHeight !== undefined ? { maxHeight: placement.maxHeight } : null),
      ...(mayStillFlip ? { opacity: 0 } : null),
    };
  }

  const contentStyle = StyleSheet.flatten([
    {
      backgroundColor: theme.colors.popover,
      borderWidth: 1,
      borderRadius: spacing.radiusMd,
      padding: spacing.xs,
      // Shadow in light, border in dark and more contrast.
      ...overlayEdge("soft"),
      // Radix Popper copies `zIndex` onto its wrapper; keeps the card above a sheet panel (`z-index: 1`).
      ...(isWeb && { zIndex: 50 }),
    },
    placementStyle,
    style,
  ]) ?? undefined;

  const body = wrapsInScroll ? (
    <ScrollView
      testID={testID ? `${testID}-scroll` : undefined}
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      onLayout={(event) => setScrollFrameHeight(event.nativeEvent.layout.height)}
      onContentSizeChange={(_width, height) => setScrollContentHeight(height)}
    >
      {children}
    </ScrollView>
  ) : (
    children
  );
  const scalesCard = !props.asChild;

  return (
    <PopoverPrimitive.Content
      forceMount
      side={placementSide}
      align={align}
      sideOffset={sideOffset}
      insets={insets}
      avoidCollisions={avoidCollisions}
      testID={testID}
      // The Overlay no longer wraps the card on native, so the card need not
      // claim presses; claiming them is what stopped inner ScrollViews on iOS.
      {...(isWeb ? null : { onStartShouldSetResponder: claimNoTouch })}
      {...props}
      {...(scalesCard ? { asChild: true } : null)}
      style={contentStyle}
    >
      {scalesCard ? <MotionView style={motionStyle}>{body}</MotionView> : body}
    </PopoverPrimitive.Content>
  );
}

/**
 * Popover Header Component
 * Optional header section for the popover content
 */
interface PopoverHeaderProps extends ViewProps {
  children: React.ReactNode;
}

function PopoverHeader({ children, style, ...props }: PopoverHeaderProps) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.xs,
          paddingVertical: spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

/**
 * Popover Body Component
 * Main content area of the popover
 */
interface PopoverBodyProps extends ViewProps {
  children: React.ReactNode;
}

function PopoverBody({ children, style, ...props }: PopoverBodyProps) {
  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.xs,
          paddingVertical: spacing.sm,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

/**
 * Popover Footer Component
 * Optional footer section for the popover content
 */
interface PopoverFooterProps extends ViewProps {
  children: React.ReactNode;
}

function PopoverFooter({ children, style, ...props }: PopoverFooterProps) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.xs,
          paddingVertical: spacing.sm,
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

/**
 * Popover Root Component
 * Manages popover state and provides context for trigger and content
 */
const PopoverRoot: typeof PopoverPrimitive.Root = PopoverPrimitive.Root;

type PopoverComponent = typeof PopoverRoot & {
  Trigger: typeof PopoverTrigger;
  Content: typeof PopoverContent;
  Header: typeof PopoverHeader;
  Body: typeof PopoverBody;
  Footer: typeof PopoverFooter;
};

/**
 * Popover Component with Sub-components
 * Properly typed interface for dot notation access (e.g., Popover.Trigger).
 * The annotation is what keeps declaration emit portable — see Dialog.tsx (TS2883).
 */
const Popover: PopoverComponent = Object.assign(PopoverRoot, {
  Trigger: PopoverTrigger,
  Content: PopoverContent,
  Header: PopoverHeader,
  Body: PopoverBody,
  Footer: PopoverFooter,
});

export {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverHeader,
  PopoverBody,
  PopoverFooter,
};
export type { PopoverTriggerRef };
