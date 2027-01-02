import React, { useMemo, useReducer, useRef } from "react";
import { View, ViewProps, Pressable, Platform, StyleProp, ViewStyle } from "react-native";
import { Pressable as SlotPressable } from "@rn-primitives/slot";
import { useTheme } from "../hooks/useTheme";
import { useDimensions } from "../hooks/useDimensions";
import { spacing } from "../constants/spacing";
import { SansSerifBoldText } from "./StyledText";
import { composeRefs } from "../lib/composeRefs";
import { translateText } from "../lib/i18n";
import { TITLE_MAX_SCALE } from "../lib/largeText";
import { useReportUncontrolled } from "../lib/reportUncontrolled";
import { type DrawerContextValue, DrawerContext, useDrawerContext } from "../internal/drawer/context";
import { DrawerOverlayContent } from "../internal/drawer/OverlayContent";
import { DrawerRailContent } from "../internal/drawer/RailContent";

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
  /**
   * The view that gets the focus back when an overlay drawer closes, for one
   * that the app opens without a `Drawer.Trigger`: pass the ref of the button
   * that opened it. It wins over the trigger.
   */
  returnFocusRef?: React.RefObject<unknown>;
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
// Utility Functions
// ============================================================================

function parseWidth(width: number | `${number}%`, screenWidth: number): number {
  return typeof width === "number" ? width : screenWidth * (parseFloat(width) / 100);
}

/** Sets the value, or flips it: a reducer so a toggle always reads the current state. */
function booleanReducer(state: boolean, action: boolean | "toggle"): boolean {
  return action === "toggle" ? !state : action;
}

/**
 * A boolean that is controlled when `controlled` is defined and held here
 * otherwise; either way `onChange` hears each change. `[value, set, toggle]`.
 */
function useControllableBoolean(
  controlled: boolean | undefined,
  defaultValue: boolean,
  onChange: ((value: boolean) => void) | undefined,
) {
  const [internal, dispatch] = useReducer(booleanReducer, defaultValue);
  const isControlled = controlled !== undefined;
  useReportUncontrolled(internal, isControlled, onChange);
  // Block bodies: these reach app code, which must not see its own handler's return value.
  const set = (next: boolean) => {
    if (isControlled) onChange?.(next);
    else dispatch(next);
  };
  const toggle = () => {
    if (isControlled) onChange?.(!controlled);
    else dispatch("toggle");
  };
  return [isControlled ? controlled : internal, set, toggle] as const;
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
  returnFocusRef,
  children,
}: DrawerProps) {
  // Resolved in the body rather than as a default parameter: the React
  // Compiler can't reorder a computed default, and skipped the component.
  const expandOnHover = expandOnHoverProp === undefined ? Platform.OS === "web" : expandOnHoverProp;

  const [open, onOpenChange, toggle] = useControllableBoolean(
    controlledOpen,
    defaultOpen,
    controlledOnOpenChange,
  );
  // Rail expand/collapse state, controlled or uncontrolled like `open`.
  const [expanded, setExpanded, toggleExpanded] = useControllableBoolean(
    controlledExpanded,
    defaultExpanded,
    controlledOnExpandedChange,
  );

  // useDimensions reacts to rotation / split-screen, unlike Dimensions.get.
  const { width: screenWidth } = useDimensions();
  const parsedWidth = parseWidth(width, screenWidth);

  const triggerRef = useRef<unknown>(null);

  const contextValue: DrawerContextValue = {
    open,
    onOpenChange,
    toggle,
    triggerRef,
    returnFocusRef,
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
  const { toggle: handlePress, triggerRef } = useDrawerContext();
  const childRef =
    asChild && React.isValidElement<{ ref?: React.Ref<unknown> }>(children) ? children.props.ref : undefined;
  const ref = useMemo(() => composeRefs(childRef, triggerRef), [childRef, triggerRef]);

  if (asChild && React.isValidElement(children)) {
    // Clone child and inject onPress directly instead of using SlotPressable
    return React.cloneElement(children as React.ReactElement<any>, {
      // The web puts the focus back by itself (`useWebModalFocus`).
      ...(Platform.OS === "web" ? null : { ref }),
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
      ref={ref}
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
  const handlePress = toggleExpanded;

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
                  numberOfLines={2}
                  maxFontSizeMultiplier={TITLE_MAX_SCALE}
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
  const handlePress = useDrawerClose();
  const resolvedLabel = accessibilityLabel ?? translateText("drawer.close", "Close") ?? "Close";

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
