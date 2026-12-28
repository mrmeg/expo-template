import * as React from "react";
import {
  Animated,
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
import { useOverlayInsets } from "../hooks/useOverlayInsets";
import { spacing } from "../constants/spacing";
import { useScalePress } from "../hooks/useScalePress";
import { useFloatingOverlay } from "../lib/floatingOverlayRegistry";
import { keepMovedFocus } from "../lib/typingFocus";
import { MotionView, type MotionStyle } from "../lib/MotionView";
import { flatStyle } from "../lib/flatStyle";
import { floatingLayerStyles, useFloatingMotion } from "../lib/floatingMotion";
import {
  menuIndicatorSlot,
  menuItemStyle,
  menuItemStyles,
  nativeItemClose,
  useMenuItemHighlight,
} from "../lib/menuItemHighlight";
import { webCollectionItem } from "../lib/webCollectionItem";
import { useBottomSheetPortalContainer } from "./bottomSheetPortal";
import * as DropdownMenuPrimitive from "./overlayPrimitives/dropdownMenu";
import type { IconName } from "./Icon";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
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

type ItemPress = DropdownMenuPrimitive.ItemProps["onPress"];

interface ItemHandlers {
  disabled?: boolean | null;
  closeOnPress?: boolean;
  onPress?: ItemPress;
  onFocus?: DropdownMenuPrimitive.ItemProps["onFocus"];
  onBlur?: DropdownMenuPrimitive.ItemProps["onBlur"];
  onPressIn?: DropdownMenuPrimitive.ItemProps["onPressIn"];
  onPressOut?: DropdownMenuPrimitive.ItemProps["onPressOut"];
}

/**
 * What Item, CheckboxItem and RadioItem share: the press scale, the
 * highlighted fill (`useMenuItemHighlight`) and the native close
 * (`nativeItemClose`; native items and the overlay close the menu through
 * `onOpenChange` alone, so it animates out).
 */
function useMenuItem({ disabled, closeOnPress, onPress, onFocus, onBlur, onPressIn, onPressOut }: ItemHandlers) {
  const { open, onOpenChange } = DropdownMenuPrimitive.useRootContext();
  const { animatedStyle, pressHandlers } = useScalePress({ disabled: !!disabled, scaleTo: 0.97, haptic: false });
  const highlight = useMenuItemHighlight({
    open,
    disabled,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    press: pressHandlers,
  });
  return {
    scaleStyle: animatedStyle,
    highlighted: highlight.highlighted,
    handlers: { ...nativeItemClose(onOpenChange, closeOnPress, onPress), ...highlight.handlers },
  };
}

const claimTouch = () => true;
const noop = () => {};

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
          style={menuItemStyle(styles.subTrigger, {
            highlighted: open || highlight.highlighted,
            fill: theme.colors.muted,
            disabled: props.disabled,
            inset,
            style: styleOverride,
          })}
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
  const { mounted, shown, onTransitionEnd, transition } = useFloatingMotion(open);

  if (!mounted) {
    return null;
  }

  const motion: MotionStyle = {
    opacity: shown ? 1 : 0,
    transform: [{ scale: shown ? 1 : 0.98 }],
    transitionProperty: ["opacity", "transform"],
    ...transition,
  };

  return (
    <MotionView style={[motion, !open && floatingLayerStyles.inert]} onTransitionEnd={onTransitionEnd}>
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
          ...StyleSheet.flatten(overlayEdge("soft")),
          ...(Platform.OS === "web" && { zIndex: 50 }),
          ...flatStyle(styleOverride),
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
  const insets = useOverlayInsets();
  const { open, onOpenChange } = DropdownMenuPrimitive.useRootContext();
  const { mounted, shown, onTransitionEnd, layerMotion, cardMotion } = useFloatingMotion(open);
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
  // The primitive Content renders through `asChild` onto a `MotionView`, so the
  // card itself scales around its own center while the primitive positions
  // and measures it; only `transform` transitions there, so the primitive's
  // hidden-until-measured opacity stays immediate. That view stands in for
  // the primitive's native Pressable, so it claims the touches that land on
  // the card's own padding, or they would reach the Overlay and close the
  // menu. A caller's own `asChild` child is the card instead, unscaled.
  const scalesCard = !props.asChild;

  return (
    <DropdownMenuPrimitive.Portal
      forceMount
      hostName={portalHost}
      {...(isWeb && sheetContainer ? { container: sheetContainer } : null)}
    >
      <FullWindowOverlay>
        <DropdownMenuPrimitive.Overlay
          forceMount
          // Native: see `nativeItemClose`. While closing the overlay takes no
          // touches, so the screen underneath (behind `FullWindowOverlay` on
          // iOS) takes them instead.
          {...(isWeb ? null : { closeOnPress: false, onPress: () => onOpenChange(false) })}
          style={isWeb ? floatingLayerStyles.webLayer : [StyleSheet.absoluteFill, !open && floatingLayerStyles.inert]}
        >
          {/* Fills the overlay so Android hit-tests the absolute Content; see Popover.tsx. */}
          <MotionView
            style={[
              StyleSheet.absoluteFill,
              open ? floatingLayerStyles.passThrough : floatingLayerStyles.inert,
              isWeb && floatingLayerStyles.webLayer,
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
                    ...StyleSheet.flatten(overlayEdge("soft")),
                    ...(isWeb && {
                      zIndex: 50,
                      cursor: "default" as any,
                      userSelect: "none" as any,
                    }),
                    ...flatStyle(styleOverride),
                  }}
                >
                  {scalesCard ? (
                    <MotionView
                      style={cardMotion}
                      {...(isWeb ? null : { onStartShouldSetResponder: claimTouch })}
                    >
                      {typeof children === "function" ? null : children}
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
  const { scaleStyle, highlighted, handlers } = useMenuItem({
    disabled: props.disabled,
    closeOnPress,
    onPress,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
  });

  const item = (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <Animated.View style={scaleStyle}>
          <DropdownMenuPrimitive.Item
            {...props}
            {...webCollectionItem(props)}
            {...handlers}
            style={menuItemStyle(menuItemStyles.item, {
              highlighted,
              fill: theme.colors.muted,
              disabled: props.disabled,
              inset,
              style: styleOverride,
            })}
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

type IndicatorItemPrimitive = typeof DropdownMenuPrimitive.CheckboxItem | typeof DropdownMenuPrimitive.RadioItem;

/** CheckboxItem and RadioItem: an item with its indicator in the left gutter. */
function IndicatorItem({
  primitive: Primitive,
  indicator,
  children,
  style: styleOverride,
  closeOnPress,
  onPress,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  ...props
}: (DropdownMenuCheckboxItemProps | DropdownMenuRadioItemProps) & {
  primitive: IndicatorItemPrimitive;
  indicator: React.ReactNode;
}) {
  const { theme } = useTheme();
  const { scaleStyle, highlighted, handlers } = useMenuItem({
    disabled: props.disabled,
    closeOnPress,
    onPress,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
  });
  const Item = Primitive as unknown as React.ComponentType<Record<string, unknown>>;

  return (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <Animated.View style={scaleStyle}>
          <Item
            {...props}
            {...webCollectionItem(props)}
            {...handlers}
            style={menuItemStyle(menuItemStyles.indicatorItem, {
              highlighted,
              fill: theme.colors.muted,
              disabled: props.disabled,
              style: styleOverride,
            })}
          >
            <View style={menuIndicatorSlot}>
              <DropdownMenuPrimitive.ItemIndicator>{indicator}</DropdownMenuPrimitive.ItemIndicator>
            </View>
            {typeof children === "function" ? null : children}
          </Item>
        </Animated.View>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );
}

/**
 * DropdownMenuCheckboxItem Component
 * Menu item with checkbox indicator
 */
type DropdownMenuCheckboxItemProps = DropdownMenuPrimitive.CheckboxItemProps;

function DropdownMenuCheckboxItem(props: DropdownMenuCheckboxItemProps) {
  const { theme } = useTheme();
  return (
    <IndicatorItem
      {...props}
      primitive={DropdownMenuPrimitive.CheckboxItem}
      indicator={
        <Icon
          name="check"
          size={16}
          color={theme.colors.text}
          {...(Platform.OS === "web" && { style: { pointerEvents: "none" as any } })}
        />
      }
    />
  );
}

/**
 * DropdownMenuRadioItem Component
 * Menu item with radio button indicator
 */
type DropdownMenuRadioItemProps = DropdownMenuPrimitive.RadioItemProps;

function DropdownMenuRadioItem(props: DropdownMenuRadioItemProps) {
  const { theme } = useTheme();
  return (
    <IndicatorItem
      {...props}
      primitive={DropdownMenuPrimitive.RadioItem}
      indicator={
        <View
          style={{
            backgroundColor: theme.colors.text,
            height: 8,
            width: 8,
            borderRadius: spacing.radiusFull,
          }}
        />
      }
    />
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
        ...flatStyle<TextStyle>(styleOverride),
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
        ...flatStyle(styleOverride),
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
  subTrigger: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: spacing.radiusSm,
    paddingHorizontal: spacing.sm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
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
