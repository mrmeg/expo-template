import * as React from "react";
import {
  Animated,
  type GestureResponderEvent,
  Platform,
  StyleSheet,
  Text,
  type TextStyle,
  View,
} from "react-native";
import { Icon } from "./Icon";
import { TextClassContext, TextColorContext, TextSelectabilityContext } from "./StyledText.context";
import { useTheme } from "../hooks/useTheme";
import { useOverlayEdge } from "../hooks/useOverlayEdge";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { durations, easings } from "../constants/motion";
import { useScalePress } from "../hooks/useScalePress";
import { usePresence } from "../hooks/usePresence";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useFloatingOverlay } from "../lib/floatingOverlayRegistry";
import { keepMovedFocus } from "../lib/typingFocus";
import { MotionView, type MotionStyle } from "../lib/MotionView";
import { useMenuItemHighlight } from "../lib/menuItemHighlight";
import { webCollectionItem } from "../lib/webCollectionItem";
import { useBottomSheetPortalContainer } from "./bottomSheetPortal";
import * as DropdownMenuPrimitive from "./overlayPrimitives/dropdownMenu";
import type { IconName } from "./Icon";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
import { useSafeAreaInsets } from "react-native-safe-area-context";
// Re-export primitives that don't need styling. Annotated with `typeof` for
// portable declaration emit — see the note in Dialog.tsx (TS2883).
const DropdownMenu: typeof DropdownMenuPrimitive.Root = DropdownMenuPrimitive.Root;
const DropdownMenuGroup: typeof DropdownMenuPrimitive.Group = DropdownMenuPrimitive.Group;
const DropdownMenuPortal: typeof DropdownMenuPrimitive.Portal = function DropdownMenuPortal({
  container,
  ...props
}: DropdownMenuPrimitive.PortalProps) {
  const sheetContainer = useBottomSheetPortalContainer();
  const resolvedContainer =
    Platform.OS === "web" ? (container ?? sheetContainer ?? undefined) : container;
  return (
    <DropdownMenuPrimitive.Portal
      {...props}
      {...(resolvedContainer !== undefined ? { container: resolvedContainer } : null)}
    />
  );
};
const DropdownMenuSub: typeof DropdownMenuPrimitive.Sub = DropdownMenuPrimitive.Sub;
const DropdownMenuRadioGroup: typeof DropdownMenuPrimitive.RadioGroup =
  DropdownMenuPrimitive.RadioGroup;

// Platform-specific overlay
const FullWindowOverlay = Platform.OS === "ios" ? RNFullWindowOverlay : React.Fragment;

/**
 * Presence and transition timing for the menu and sub-menu: enter over
 * `normal` with the enter easing, exit over `fast` with the exit easing.
 * Callers declare `transitionProperty` for the view's whole life (Reanimated
 * ignores one first declared with the value change); reduce motion drops the
 * duration, so every change is immediate.
 */
function useMenuPresence(open: boolean) {
  const reduceMotion = useReducedMotion();
  const presence = usePresence(open, reduceMotion ? 0 : durations.fast);
  const transition: MotionStyle = reduceMotion
    ? {}
    : {
      transitionDuration: presence.shown ? `${durations.normal}ms` : `${durations.fast}ms`,
      transitionTimingFunction: presence.shown ? easings.enter : easings.exit,
    };
  return { ...presence, transition };
}

type ItemPress = DropdownMenuPrimitive.ItemProps["onPress"];

/**
 * Native: items and the overlay close the menu through `onOpenChange` alone.
 * The primitive's own `closeOnPress` clears the trigger position and content
 * layout first, and its Portal renders nothing without a trigger position, so
 * the menu vanished instead of animating out. The position stays until the
 * next open measures the trigger again; the Content's unmount clears the
 * layout. Web closes through Radix, unchanged.
 */
function useNativeClose(closeOnPress: boolean | undefined, onPress: ItemPress) {
  const { onOpenChange } = DropdownMenuPrimitive.useRootContext();
  if (Platform.OS === "web") {
    return { closeOnPress, onPress };
  }
  return {
    closeOnPress: false,
    onPress: (event: GestureResponderEvent) => {
      if (closeOnPress !== false) onOpenChange(false);
      onPress?.(event);
    },
  };
}

const claimTouch = () => true;
const noop = () => {};

/**
 * Web pointer and focus styles shared by every item: the highlighted fill
 * (`useMenuItemHighlight`) replaces the browser outline.
 */
function webItemStyle(disabled: boolean | null | undefined) {
  return Platform.OS === "web"
    ? {
      cursor: disabled ? "not-allowed" : ("pointer" as any),
      outlineStyle: "none" as any,
      userSelect: "none" as any,
    }
    : null;
}

/**
 * DropdownMenuTrigger Component
 * Wraps the primitive Trigger to default `accessibilityRole="button"`.
 *
 * The underlying @rn-primitives Trigger renders a RN-Web Pressable (or a Slot
 * when `asChild`) without a role, so on web it becomes `role="generic"` —
 * breaking screen-reader semantics and `getByRole("button")` queries. When
 * `asChild` is used, the child's own role still wins (the Slot merges child
 * props over slot props), so this only fills the gap when none is set.
 */
type DropdownMenuTriggerProps = DropdownMenuPrimitive.TriggerProps;

function DropdownMenuTrigger({ disabled, ...props }: DropdownMenuTriggerProps) {
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!disabled,
    scaleTo: 0.97,
    haptic: false,
  });

  return (
    <Animated.View style={scaleStyle}>
      <DropdownMenuPrimitive.Trigger
        accessibilityRole="button"
        disabled={disabled}
        {...props}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
      />
    </Animated.View>
  );
}

/**
 * DropdownMenuSubTrigger Component
 * Trigger for sub-menus with automatic chevron icon
 * Shows ChevronRight on web, ChevronDown/ChevronUp on native based on open state
 */
type DropdownMenuSubTriggerProps = DropdownMenuPrimitive.SubTriggerProps & {
  inset?: boolean;
};

function DropdownMenuSubTrigger({
  inset = false,
  children,
  style: styleOverride,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  ...props
}: DropdownMenuSubTriggerProps) {
  const { theme } = useTheme();
  const { open } = DropdownMenuPrimitive.useSubContext();
  const { open: menuOpen } = DropdownMenuPrimitive.useRootContext();
  // No press scale here: the highlighted fill is the pressed cue.
  const highlight = useMenuItemHighlight({
    open: menuOpen,
    disabled: props.disabled,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    press: { onPressIn: noop, onPressOut: noop },
  });
  const iconName: IconName = Platform.OS === "web" ? "chevron-right" : open ? "chevron-up" : "chevron-down";

  return (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <DropdownMenuPrimitive.SubTrigger
          {...props}
          {...webCollectionItem(props)}
          {...highlight.handlers}
          style={{
            ...styles.subTrigger,
            backgroundColor: open || highlight.highlighted ? theme.colors.muted : "transparent",
            ...webItemStyle(props.disabled),
            ...(props.disabled && { opacity: interaction.disabledOpacity }),
            ...(inset && { paddingLeft: spacing.xl }),
            ...(styleOverride && typeof styleOverride !== "function"
              ? StyleSheet.flatten(styleOverride)
              : {}),
          }}
        >
          {typeof children === "function" ? null : children}
          <View style={{ marginLeft: "auto" as any }}>
            <Icon name={iconName} size={16} color={theme.colors.text} />
          </View>
        </DropdownMenuPrimitive.SubTrigger>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );
}

/**
 * DropdownMenuSubContent Component
 * Content container for sub-menus
 *
 * Native renders the sub-menu inline in the menu, so its wrapper fades and
 * scales from 0.98 around the sub-menu's own center, and stays mounted until
 * its transition ends. Web renders it through the primitive's own portal,
 * outside this wrapper and without `forceMount`, so there it appears and
 * leaves without a transition.
 */
type DropdownMenuSubContentProps = DropdownMenuPrimitive.SubContentProps;

function DropdownMenuSubContent({
  style: styleOverride,
  ...props
}: DropdownMenuSubContentProps) {
  const { theme } = useTheme();
  const overlayEdge = useOverlayEdge();
  const { open } = DropdownMenuPrimitive.useSubContext();
  const { mounted, shown, onTransitionEnd, transition } = useMenuPresence(open);

  if (!mounted) {
    return null;
  }

  const shadowStyle = StyleSheet.flatten(overlayEdge("soft"));
  const motion: MotionStyle = {
    opacity: shown ? 1 : 0,
    transform: [{ scale: shown ? 1 : 0.98 }],
    transitionProperty: ["opacity", "transform"],
    ...transition,
  };

  return (
    <MotionView style={[motion, !open && styles.inert]} onTransitionEnd={onTransitionEnd}>
      <DropdownMenuPrimitive.SubContent
        forceMount
        {...props}
        style={{
          backgroundColor: theme.colors.popover,
          borderWidth: 1,
          borderRadius: spacing.radiusMd,
          padding: spacing.xs,
          minWidth: 192,
          overflow: "hidden",
          ...shadowStyle,
          ...(Platform.OS === "web" && {
            zIndex: 50,
          }),
          ...(styleOverride && typeof styleOverride !== "function"
            ? StyleSheet.flatten(styleOverride)
            : {}),
        }}
      />
    </MotionView>
  );
}

/**
 * DropdownMenuContent Component
 * Main dropdown content with portal, overlay, and animation
 *
 * Positioning props:
 * - side: Which side of the trigger to position on ("top" | "bottom" | "left" | "right")
 * - align: Alignment relative to the trigger ("start" | "center" | "end")
 * - sideOffset: Distance from the trigger in pixels (default: 4)
 *
 * Fades in and out, and the card scales from 0.98: the portal, overlay and
 * content are force-mounted and rendered while `usePresence` keeps them, and
 * the fading layer's own transition-end unmounts them.
 */
type DropdownMenuContentProps = DropdownMenuPrimitive.ContentProps & {
  portalHost?: string;
};

function DropdownMenuContent({
  side,
  align = "start",
  sideOffset = 4,
  portalHost,
  style: styleOverride,
  children,
  onPointerDownOutside,
  onCloseAutoFocus,
  ...props
}: DropdownMenuContentProps) {
  const { theme } = useTheme();
  const overlayEdge = useOverlayEdge();
  const insets = useSafeAreaInsets();
  const { open, onOpenChange } = DropdownMenuPrimitive.useRootContext();
  const { mounted, shown, onTransitionEnd, transition } = useMenuPresence(open);
  useFloatingOverlay(open, () => onOpenChange(false));
  const sheetContainer = useBottomSheetPortalContainer();

  if (!mounted) {
    return null;
  }

  const isWeb = Platform.OS === "web";
  // Web: the trigger's pointerdown toggles the menu open, and the same
  // pointerdown reaches the still-mounted content's dismissable layer as an
  // outside press, which closed it again, so the trigger could not reopen a
  // menu that was fading out. Until the menu is shown again (exiting, or in
  // its enter frames) an outside press does not dismiss it. Focus outside
  // never dismisses: the modal menu already prevents it.
  const outsidePress = isWeb
    ? {
      onPointerDownOutside: (event: Parameters<NonNullable<typeof onPointerDownOutside>>[0]) => {
        onPointerDownOutside?.(event);
        if (!shown) event.preventDefault();
      },
    }
    : { onPointerDownOutside };
  const shadowStyle = StyleSheet.flatten(overlayEdge("soft"));
  const layerMotion: MotionStyle = { opacity: shown ? 1 : 0, transitionProperty: "opacity", ...transition };
  const cardMotion: MotionStyle = {
    transform: [{ scale: shown ? 1 : 0.98 }],
    transitionProperty: "transform",
    ...transition,
  };
  // The primitive Content renders through `asChild` onto a `MotionView`, so the
  // card itself scales around its own center while the primitive positions
  // and measures it; only `transform` transitions there, so the primitive's
  // hidden-until-measured opacity stays immediate. That view stands in for
  // the primitive's native Pressable, so it claims the touches that land on
  // the card's own padding, or they would reach the Overlay and close the
  // menu. A caller's own `asChild` child is the card instead, unscaled.
  const scalesCard = !props.asChild;
  const body = typeof children === "function" ? null : children;

  return (
    <DropdownMenuPrimitive.Portal
      forceMount
      hostName={portalHost}
      {...(isWeb && sheetContainer ? { container: sheetContainer } : null)}
    >
      <FullWindowOverlay>
        <DropdownMenuPrimitive.Overlay
          forceMount
          // Native: see `useNativeClose`. While closing the overlay takes no
          // touches, so the screen underneath (behind `FullWindowOverlay` on
          // iOS) takes them instead.
          {...(isWeb ? null : { closeOnPress: false, onPress: () => onOpenChange(false) })}
          style={isWeb ? styles.webLayer : [StyleSheet.absoluteFill, !open && styles.inert]}
        >
          {/* Fills the overlay so Android hit-tests the absolute Content; see Popover.tsx. */}
          <MotionView
            style={[
              StyleSheet.absoluteFill,
              open ? styles.passThrough : styles.inert,
              isWeb && styles.webLayer,
              layerMotion,
            ]}
            onTransitionEnd={onTransitionEnd}
          >
            <TextClassContext.Provider value="">
              <TextSelectabilityContext.Provider value={false}>
                <DropdownMenuPrimitive.Content
                  forceMount
                  side={side}
                  align={align}
                  sideOffset={sideOffset}
                  insets={insets}
                  avoidCollisions={true}
                  {...props}
                  onCloseAutoFocus={(event: Event) => {
                    onCloseAutoFocus?.(event);
                    keepMovedFocus(event);
                  }}
                  {...outsidePress}
                  {...(scalesCard ? { asChild: true } : null)}
                  style={{
                    backgroundColor: theme.colors.popover,
                    borderWidth: 1,
                    borderRadius: spacing.radiusSm,
                    padding: spacing.xs,
                    minWidth: 128,
                    overflow: "hidden",
                    ...shadowStyle,
                    ...(isWeb && {
                      zIndex: 50,
                      cursor: "default" as any,
                      userSelect: "none" as any,
                    }),
                    ...(styleOverride && typeof styleOverride !== "function"
                      ? StyleSheet.flatten(styleOverride)
                      : {}),
                  }}
                >
                  {scalesCard ? (
                    <MotionView
                      style={cardMotion}
                      {...(isWeb ? null : { onStartShouldSetResponder: claimTouch })}
                    >
                      {body}
                    </MotionView>
                  ) : (
                    children
                  )}
                </DropdownMenuPrimitive.Content>
              </TextSelectabilityContext.Provider>
            </TextClassContext.Provider>
          </MotionView>
        </DropdownMenuPrimitive.Overlay>
      </FullWindowOverlay>
    </DropdownMenuPrimitive.Portal>
  );
}

/**
 * DropdownMenuItem Component
 * Standard menu item with optional destructive variant
 */
type DropdownMenuItemProps = DropdownMenuPrimitive.ItemProps & {
  inset?: boolean;
  variant?: "default" | "destructive";
};

function DropdownMenuItem({
  inset = false,
  variant = "default",
  style: styleOverride,
  closeOnPress,
  onPress,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  ...props
}: DropdownMenuItemProps) {
  const { theme } = useTheme();
  const { open } = DropdownMenuPrimitive.useRootContext();
  const close = useNativeClose(closeOnPress, onPress);
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!props.disabled,
    scaleTo: 0.97,
    haptic: false,
  });
  const highlight = useMenuItemHighlight({
    open,
    disabled: props.disabled,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    press: pressHandlers,
  });

  const item = (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <Animated.View style={scaleStyle}>
          <DropdownMenuPrimitive.Item
            {...props}
            {...webCollectionItem(props)}
            {...close}
            {...highlight.handlers}
            style={{
              ...styles.item,
              ...(highlight.highlighted && { backgroundColor: theme.colors.muted }),
              ...webItemStyle(props.disabled),
              ...(props.disabled && { opacity: interaction.disabledOpacity }),
              ...(inset && { paddingLeft: spacing.xl }),
              ...(styleOverride && typeof styleOverride !== "function"
                ? StyleSheet.flatten(styleOverride)
                : {}),
            }}
          />
        </Animated.View>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );

  // Destructive: the item's text takes the destructive color through
  // `TextColorContext` (StyledText reads it). `Icon` does not read the
  // context, so an icon in the item takes `color="destructive"`.
  return variant === "destructive" ? (
    <TextColorContext.Provider value={theme.colors.destructive}>{item}</TextColorContext.Provider>
  ) : (
    item
  );
}

/**
 * DropdownMenuCheckboxItem Component
 * Menu item with checkbox indicator
 */
type DropdownMenuCheckboxItemProps = DropdownMenuPrimitive.CheckboxItemProps;

function DropdownMenuCheckboxItem({
  children,
  style: styleOverride,
  closeOnPress,
  onPress,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  ...props
}: DropdownMenuCheckboxItemProps) {
  const { theme } = useTheme();
  const { open } = DropdownMenuPrimitive.useRootContext();
  const close = useNativeClose(closeOnPress, onPress);
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!props.disabled,
    scaleTo: 0.97,
    haptic: false,
  });
  const highlight = useMenuItemHighlight({
    open,
    disabled: props.disabled,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    press: pressHandlers,
  });

  return (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <Animated.View style={scaleStyle}>
          <DropdownMenuPrimitive.CheckboxItem
            {...props}
            {...webCollectionItem(props)}
            {...close}
            {...highlight.handlers}
            style={{
              ...styles.indicatorItem,
              ...(highlight.highlighted && { backgroundColor: theme.colors.muted }),
              ...webItemStyle(props.disabled),
              ...(props.disabled && { opacity: interaction.disabledOpacity }),
              ...(styleOverride && typeof styleOverride !== "function"
                ? StyleSheet.flatten(styleOverride)
                : {}),
            }}
          >
            <View
              style={{
                position: "absolute",
                left: spacing.sm,
                height: 14,
                width: 14,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <DropdownMenuPrimitive.ItemIndicator>
                <Icon
                  name="check"
                  size={16}
                  color={theme.colors.text}
                  {...(Platform.OS === "web" && { style: { pointerEvents: "none" as any } })}
                />
              </DropdownMenuPrimitive.ItemIndicator>
            </View>
            {typeof children === "function" ? null : children}
          </DropdownMenuPrimitive.CheckboxItem>
        </Animated.View>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );
}

/**
 * DropdownMenuRadioItem Component
 * Menu item with radio button indicator
 */
type DropdownMenuRadioItemProps = DropdownMenuPrimitive.RadioItemProps;

function DropdownMenuRadioItem({
  children,
  style: styleOverride,
  closeOnPress,
  onPress,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  ...props
}: DropdownMenuRadioItemProps) {
  const { theme } = useTheme();
  const { open } = DropdownMenuPrimitive.useRootContext();
  const close = useNativeClose(closeOnPress, onPress);
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!props.disabled,
    scaleTo: 0.97,
    haptic: false,
  });
  const highlight = useMenuItemHighlight({
    open,
    disabled: props.disabled,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    press: pressHandlers,
  });

  return (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <Animated.View style={scaleStyle}>
          <DropdownMenuPrimitive.RadioItem
            {...props}
            {...webCollectionItem(props)}
            {...close}
            {...highlight.handlers}
            style={{
              ...styles.indicatorItem,
              ...(highlight.highlighted && { backgroundColor: theme.colors.muted }),
              ...webItemStyle(props.disabled),
              ...(props.disabled && { opacity: interaction.disabledOpacity }),
              ...(styleOverride && typeof styleOverride !== "function"
                ? StyleSheet.flatten(styleOverride)
                : {}),
            }}
          >
            <View
              style={{
                position: "absolute",
                left: spacing.sm,
                height: 14,
                width: 14,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <DropdownMenuPrimitive.ItemIndicator>
                <View
                  style={{
                    backgroundColor: theme.colors.text,
                    height: 8,
                    width: 8,
                    borderRadius: spacing.radiusFull,
                  }}
                />
              </DropdownMenuPrimitive.ItemIndicator>
            </View>
            {typeof children === "function" ? null : children}
          </DropdownMenuPrimitive.RadioItem>
        </Animated.View>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );
}

/**
 * DropdownMenuLabel Component
 * Label for menu sections
 */
type DropdownMenuLabelProps = DropdownMenuPrimitive.LabelProps & {
  inset?: boolean;
};

function DropdownMenuLabel({
  inset = false,
  style: styleOverride,
  ...props
}: DropdownMenuLabelProps) {
  const { theme } = useTheme();

  return (
    <DropdownMenuPrimitive.Label
      {...props}
      style={{
        paddingHorizontal: spacing.sm,
        paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
        fontSize: 14,
        fontWeight: "500" as TextStyle["fontWeight"],
        color: theme.colors.text,
        userSelect: "none",
        ...(inset && { paddingLeft: spacing.xl }),
        ...(styleOverride && typeof styleOverride !== "function"
          ? StyleSheet.flatten(styleOverride)
          : {}),
      }}
    />
  );
}

/**
 * DropdownMenuSeparator Component
 * Visual divider between menu sections
 */
type DropdownMenuSeparatorProps = DropdownMenuPrimitive.SeparatorProps;

function DropdownMenuSeparator({
  style: styleOverride,
  ...props
}: DropdownMenuSeparatorProps) {
  const { theme } = useTheme();

  return (
    <DropdownMenuPrimitive.Separator
      {...props}
      style={{
        backgroundColor: theme.colors.border,
        marginHorizontal: -spacing.xs,
        marginVertical: spacing.xs,
        height: 1,
        ...(styleOverride && typeof styleOverride !== "function"
          ? StyleSheet.flatten(styleOverride)
          : {}),
      }}
    />
  );
}

/**
 * DropdownMenuShortcut Component
 * Text component for displaying keyboard shortcuts
 */
interface DropdownMenuShortcutProps {
  children?: React.ReactNode;
  text?: string;
  style?: TextStyle;
}

function DropdownMenuShortcut({ children, text, style: styleOverride, ...props }: DropdownMenuShortcutProps) {
  const { theme } = useTheme();

  return (
    <Text
      {...props}
      style={[
        {
          marginLeft: "auto" as any,
          fontSize: 12,
          letterSpacing: 0,
          color: theme.colors.text,
          opacity: 0.6,
          userSelect: "none",
        },
        styleOverride,
      ]}
    >
      {text ?? children}
    </Text>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  // Overlay layer: covers the screen without swallowing touches (style, not the
  // deprecated `pointerEvents` prop).
  passThrough: { pointerEvents: "box-none" },
  // A menu animating out takes no touches, so the screen underneath does.
  inert: { pointerEvents: "none" },
  // Keeps the fading layer above a sheet panel (`z-index: 1`) inside a `<dialog>`.
  webLayer: { zIndex: 50 },
  item: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: spacing.sm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
    // Native rows reach the touch target (44 pt iOS, 48 dp Android); web keeps
    // its compact pointer rows.
    ...Platform.select({ web: null, default: { minHeight: spacing.touchTarget } }),
    backgroundColor: "transparent",
  },
  subTrigger: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: spacing.radiusSm,
    paddingHorizontal: spacing.sm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
    ...Platform.select({ web: null, default: { minHeight: spacing.touchTarget } }),
  },
  indicatorItem: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: spacing.radiusSm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    ...Platform.select({ web: null, default: { minHeight: spacing.touchTarget } }),
    backgroundColor: "transparent",
  },
});

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
};

export type {
  DropdownMenuTriggerProps,
  DropdownMenuSubTriggerProps,
  DropdownMenuSubContentProps,
  DropdownMenuContentProps,
  DropdownMenuItemProps,
  DropdownMenuCheckboxItemProps,
  DropdownMenuRadioItemProps,
  DropdownMenuLabelProps,
  DropdownMenuSeparatorProps,
  DropdownMenuShortcutProps,
};
