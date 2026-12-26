import type { IconProps } from "./Icon";
import { Icon } from "./Icon";
import { TextClassContext, TextColorContext, TextSelectabilityContext } from "./StyledText.context";
import { spacing } from "../constants/spacing";
import { webCollectionItem } from "../lib/webCollectionItem";
import { getWebHitInsets, verticalSlopFor, WebHitTarget } from "../lib/webHitTarget";
import { webSpacePress } from "../lib/webSpacePress";
import { interaction } from "../constants/interaction";
import { hapticSelection } from "../lib/haptics";
import { useTheme } from "../hooks/useTheme";
import { useShape } from "../hooks/useShape";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useScalePress } from "../hooks/useScalePress";
import { useReducedMotion } from "../hooks/useReduceMotion";
import * as ToggleGroupPrimitive from "@rn-primitives/toggle-group";
import * as React from "react";
import { Animated, Platform, StyleSheet } from "react-native";
import { defaultShapeRadius } from "../state/themeStore";
import { StyledText } from "./StyledText";

// Size configurations (same as Toggle)
const TOGGLE_GROUP_SIZES = {
  sm: {
    height: 32,
    minWidth: 32,
    paddingHorizontal: spacing.sm,
    fontSize: 12,
    iconSize: spacing.iconSm,
  },
  default: {
    height: 36,
    minWidth: 36,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    iconSize: spacing.iconMd,
  },
  lg: {
    height: 40,
    minWidth: 40,
    paddingHorizontal: spacing.lg,
    fontSize: 14,
    iconSize: spacing.iconMd,
  },
};

type ToggleGroupVariant = "default" | "outline" | "chip";
type ToggleGroupSize = "sm" | "default" | "lg";

// Context to share variant/size with items
interface ToggleGroupContextValue {
  variant: ToggleGroupVariant;
  size: ToggleGroupSize;
  /** The group's own `disabled`, which disables every item. */
  disabled: boolean;
}

const ToggleGroupContext = React.createContext<ToggleGroupContextValue | null>(null);

function useToggleGroupContext() {
  const context = React.use(ToggleGroupContext);
  if (context === null) {
    throw new Error(
      "ToggleGroup compound components cannot be rendered outside the ToggleGroup component"
    );
  }
  return context;
}

type ToggleGroupProps = ToggleGroupPrimitive.RootProps & {
  /**
   * Visual style variant
   * - default: transparent items, each with its own edge
   * - outline: joined items that share the edge between them, the selected
   *   ones filled with `primary`
   * - chip: separate filter chips in a row that wraps onto more lines, each
   *   rounded with the look's control radius (the `button` shape slot), the
   *   selected ones filled with `primary`
   *
   * An unselected item's edge is the `input` token, the 3:1 edge every control
   * has; a selected one's is `primary`.
   */
  variant?: ToggleGroupVariant;
  /**
   * Size of the toggle buttons
   * - sm: 32px height
   * - default: 36px height
   * - lg: 40px height
   * The box grows taller with the label at large text sizes. Native targets
   * reach `spacing.touchTarget` through vertical `hitSlop`; web through a
   * transparent hit extender.
   */
  size?: ToggleGroupSize;
};

/**
 * ToggleGroup Component
 * A group of toggle buttons for single or multiple selection
 * Using @rn-primitives/toggle-group with DaisyUI theme integration
 *
 * Usage (Single Selection):
 * ```tsx
 * const [alignment, setAlignment] = useState('left');
 * <ToggleGroup type="single" value={alignment} onValueChange={setAlignment}>
 *   <ToggleGroupItem value="left"><StyledText>Left</StyledText></ToggleGroupItem>
 *   <ToggleGroupItem value="center"><StyledText>Center</StyledText></ToggleGroupItem>
 *   <ToggleGroupItem value="right"><StyledText>Right</StyledText></ToggleGroupItem>
 * </ToggleGroup>
 * ```
 *
 * Usage (Multiple Selection):
 * ```tsx
 * const [formats, setFormats] = useState(['bold']);
 * <ToggleGroup type="multiple" value={formats} onValueChange={setFormats}>
 *   <ToggleGroupItem value="bold"><StyledText>Bold</StyledText></ToggleGroupItem>
 *   <ToggleGroupItem value="italic"><StyledText>Italic</StyledText></ToggleGroupItem>
 * </ToggleGroup>
 * ```
 *
 * Usage (Filter chips, with counts):
 * ```tsx
 * <ToggleGroup type="single" variant="chip" value={filter} onValueChange={setFilter}>
 *   <ToggleGroupItem value="waiting" count={3}><StyledText>Waiting</StyledText></ToggleGroupItem>
 *   <ToggleGroupItem value="ready" count={12}><StyledText>Ready</StyledText></ToggleGroupItem>
 * </ToggleGroup>
 * ```
 */
function ToggleGroup({
  variant = "default",
  size = "default",
  children,
  ...props
}: ToggleGroupProps) {
  const { getShadowStyle } = useTheme();

  const groupDisabled = !!props.disabled;
  const contextValue = React.useMemo(
    () => ({ variant, size, disabled: groupDisabled }),
    [variant, size, groupDisabled],
  );

  // The primitive reports a change once per user selection (single or
  // multiple), which is the selection-haptic moment; forward it unchanged.
  const { onValueChange } = props;
  const handleValueChange = React.useCallback(
    (value: string | string[] | undefined) => {
      hapticSelection();
      (onValueChange as ((next: string | string[] | undefined) => void) | undefined)?.(value);
    },
    [onValueChange],
  );

  // Count valid children for first/last detection
  const childrenArray = React.Children.toArray(children);
  const validChildren = childrenArray.filter(
    (child) => React.isValidElement(child) && child.type === ToggleGroupItem
  );
  const childCount = validChildren.length;

  // Clone children with position props. The running item index lives on an
  // object: the React Compiler can't compile a reassigned `let` captured by
  // the callback, and skipped the component.
  const position = { itemIndex: 0 };
  const enhancedChildren = React.Children.map(children, (child) => {
    if (React.isValidElement(child) && child.type === ToggleGroupItem) {
      const isFirst = position.itemIndex === 0;
      const isLast = position.itemIndex === childCount - 1;
      position.itemIndex += 1;
      return React.cloneElement(child as React.ReactElement<ToggleGroupItemProps>, {
        isFirst,
        isLast,
      });
    }
    return child;
  });

  // The web primitive's Root/Item render generic roles (Radix's `group`, then
  // `role='button'` on every item) while Radix still emits `aria-checked` for a
  // single-select item — invalid on a button. Name the roles the way native
  // already does: a radiogroup of radios, or a group of (aria-pressed) buttons.
  const webRoles =
    Platform.OS === "web" ? { role: props.type === "single" ? ("radiogroup" as const) : ("group" as const) } : undefined;

  return (
    <ToggleGroupPrimitive.Root
      {...props}
      {...webRoles}
      onValueChange={handleValueChange}
      style={
        variant === "chip"
          ? // Separate chips that wrap onto more lines: the row takes the
            // width it is given (no `fit-content` on web, or nothing wraps).
            styles.chipRow
          : {
            flexDirection: "row",
            alignItems: "center",
            borderRadius: spacing.radiusMd,
            // No shadow on Android - causes text background artifact
            ...(variant === "outline" && Platform.OS === "ios" && getShadowStyle("subtle")),
            ...(Platform.OS === "web" && {
              width: "fit-content" as any,
            }),
          }
      }
    >
      <ToggleGroupContext.Provider value={contextValue}>
        {enhancedChildren}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
}

type ToggleGroupItemProps = ToggleGroupPrimitive.ItemProps & {
  /**
   * A count after the label, such as how many results a filter has. `0` is
   * shown; leave it unset for none. It reads as part of the item's name.
   */
  count?: number;
  /**
   * Automatically set by ToggleGroup parent - don't set manually
   */
  isFirst?: boolean;
  /**
   * Automatically set by ToggleGroup parent - don't set manually
   */
  isLast?: boolean;
};

/**
 * ToggleGroupItem Component
 * Individual toggle button within a ToggleGroup
 * Position (first/last) is automatically detected for rounded corners
 */
function ToggleGroupItem({
  isFirst = false,
  isLast = false,
  count,
  children,
  ...props
}: ToggleGroupItemProps) {
  const { theme, withAlpha, getContrastingColor, getFocusRingStyle } = useTheme();
  const context = useToggleGroupContext();
  const { value: groupValue, type: groupType } = ToggleGroupPrimitive.useRootContext();
  // See ToggleGroup: give the web item the role its aria state is valid on.
  const webRole =
    Platform.OS === "web" ? { role: groupType === "single" ? ("radio" as const) : ("button" as const) } : undefined;
  const sizeConfig = TOGGLE_GROUP_SIZES[context.size];
  const focusRingStyle = getFocusRingStyle();
  const isChip = context.variant === "chip";
  // Chips take the look's control radius (the `button` slot), so they match
  // buttons and fields in every look.
  const chipRadius = useShape("button")?.borderRadius ?? (defaultShapeRadius.button as number);
  // A disabled group disables every item: the primitive already refuses the
  // press, and the dimming, cursor and press scale follow it here.
  const disabled = context.disabled || !!props.disabled;
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled,
    scaleTo: interaction.pressedScale,
    haptic: false,
    reducedMotionOpacity: true,
  });
  const reduceMotion = useReducedMotion();

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();

  // Check if this item is selected
  const isSelected = ToggleGroupPrimitive.utils.getIsSelected(groupValue, props.value);

  // Determine the actual background color for this item
  const itemBgColor = (() => {
    if ((context.variant === "outline" || isChip) && isSelected) return theme.colors.primary;
    if (context.variant === "default" && isSelected) return theme.colors.background;
    return theme.colors.background;
  })();

  // Calculate text color with contrast against the actual background
  const textColor = isSelected
    ? getContrastingColor(itemBgColor, theme.colors.foreground, theme.colors.background)
    : theme.colors.foreground;

  // The count reads the item's text color (TextColorContext), in tabular
  // figures so a changing number does not shift the label.
  const countLabel =
    count === undefined ? null : (
      <StyledText
        testID="toggle-group-item-count"
        style={[styles.count, { fontSize: sizeConfig.fontSize }]}
      >
        {String(count)}
      </StyledText>
    );

  // Touch target, as in Toggle: vertical only, so joined items and chips in
  // an 8pt-gap row never share one. Native slop reaches `spacing.touchTarget`;
  // web reaches 44pt through a transparent child inside the drawn box.
  const slop = verticalSlopFor(sizeConfig.height);
  const hitTarget = (
    <WebHitTarget
      insets={Platform.OS === "web" ? getWebHitInsets(undefined, sizeConfig.height) : null}
      border={styles.item.borderWidth}
    />
  );

  return (
    <TextColorContext.Provider value={textColor}>
      <TextClassContext.Provider value="">
        <Animated.View style={scaleStyle}>
        <ToggleGroupPrimitive.Item
          {...props}
          {...webRole}
          {...webCollectionItem(props)}
          {...webSpacePress(props.onKeyDown)}
          onPressIn={pressHandlers.onPressIn}
          onPressOut={pressHandlers.onPressOut}
          onFocus={showFocusRing}
          onBlur={hideFocusRing}
          style={{
            ...styles.item,
            // `minHeight`, so a label scaled up by the system text size grows
            // the box instead of clipping.
            minHeight: sizeConfig.height,
            minWidth: sizeConfig.minWidth,
            paddingHorizontal: sizeConfig.paddingHorizontal,
            // Base variant styles
            ...(context.variant === "default" && !isSelected && {
              backgroundColor: "transparent",
              borderColor: theme.colors.input,
            }),
            ...(context.variant === "default" && isSelected && {
              backgroundColor: withAlpha(theme.colors.primary, 0.1),
              borderColor: theme.colors.primary,
            }),
            // Outline and chip variant styles
            ...((context.variant === "outline" || isChip) && !isSelected && {
              backgroundColor: "transparent",
              borderColor: theme.colors.input,
            }),
            ...((context.variant === "outline" || isChip) && isSelected && {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.primary,
            }),
            // Remove borders between items (except first)
            ...(context.variant === "outline" && !isFirst && {
              borderLeftWidth: 0,
            }),
            // Border radius handling: every chip is rounded on its own; the
            // joined variants round only the ends of the row.
            ...(isChip
              ? { borderRadius: chipRadius }
              : {
                borderRadius: 0, // Remove all radius by default
                ...(isFirst && {
                  borderTopLeftRadius: spacing.radiusMd,
                  borderBottomLeftRadius: spacing.radiusMd,
                }),
                ...(isLast && {
                  borderTopRightRadius: spacing.radiusMd,
                  borderBottomRightRadius: spacing.radiusMd,
                }),
                // Single item (both first and last)
                ...(isFirst && isLast && {
                  borderRadius: spacing.radiusMd,
                }),
              }),
            // Disabled state
            opacity: disabled ? 0.5 : 1,
            // Web-specific styles
            ...(Platform.OS === "web" && {
              cursor: disabled ? "not-allowed" : ("pointer" as any),
              ...(!reduceMotion && { transition: "all 150ms" }),
              userSelect: "none" as any,
              // Ensure proper z-index on focus
              ...(isSelected && {
                zIndex: 10,
              }),
            }),
            ...(focused && !disabled ? focusRingStyle : null),
          }}
          hitSlop={props.hitSlop ?? { top: slop, bottom: slop }}
        >
          {typeof children === "function" ? (
            (state: any) => (
              <>
                <TextSelectabilityContext.Provider value={false}>
                  {children(state)}
                  {countLabel}
                </TextSelectabilityContext.Provider>
                {hitTarget}
              </>
            )
          ) : (
            <>
              <TextSelectabilityContext.Provider value={false}>
                {children}
                {countLabel}
              </TextSelectabilityContext.Provider>
              {hitTarget}
            </>
          )}
        </ToggleGroupPrimitive.Item>
        </Animated.View>
      </TextClassContext.Provider>
    </TextColorContext.Provider>
  );
}

/**
 * ToggleGroupIcon Component
 * Icon wrapper for use inside ToggleGroup items
 * Takes `Icon`'s props; the color defaults to the ToggleGroup's text color, and the
 * icon is decorative (the control's label names it).
 *
 * Usage:
 * ```tsx
 * <ToggleGroupItem value="bold">
 *   <ToggleGroupIcon name="bold" />
 * </ToggleGroupItem>
 * ```
 */
function ToggleGroupIcon(props: IconProps) {
  const contextColor = React.use(TextColorContext);
  return <Icon decorative color={contextColor} {...props} />;
}

const styles = /*#__PURE__*/ StyleSheet.create({
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  count: {
    fontVariant: ["tabular-nums"],
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1,
    flexShrink: 0,
  },
});

export { ToggleGroup, ToggleGroupIcon, ToggleGroupItem };
export type { ToggleGroupProps, ToggleGroupSize, ToggleGroupVariant };
