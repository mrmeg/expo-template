import * as React from "react";
import { Animated, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import * as TabsPrimitive from "@rn-primitives/tabs";
import { StyledText } from "./StyledText";
import { TextClassContext, TextColorContext } from "./StyledText.context";
import { Icon, type IconName } from "./Icon";
import { useTheme } from "../hooks/useTheme";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useScalePress } from "../hooks/useScalePress";
import {
  controlledId,
  idToken,
  labellingId,
  LinkedHalf,
  useLinkedHalf,
  useLinkedId,
  useLinkRegistry,
  type LinkAttributes,
  type LinkRegistry,
} from "../hooks/useLinkedId";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { spacing } from "../constants/spacing";
import { shouldUseNativeDriver } from "../lib/animations";
import { raisedSelectionFill } from "../lib/selectionFill";
import { webCollectionItem } from "../lib/webCollectionItem";

// ============================================================================
// Size configs
// ============================================================================

const SIZE_CONFIGS = {
  sm: { height: 32, paddingHorizontal: spacing.sm, fontSize: 12, iconSize: spacing.iconSm },
  md: { height: 36, paddingHorizontal: spacing.md, fontSize: 13, iconSize: spacing.iconMd },
};

/** Web, size `md`: 16 px from a 360 px window up, and 8 at 320, where three tabs cut "Overview". */
const NARROW_MD_PADDING = `clamp(${spacing.sm}px, calc(20vw - 56px), ${spacing.md}px)`;

/** How far a label grows with the system text size: the tabs share one row, which does not. */
const MAX_LABEL_SCALE = 1.2;

// ============================================================================
// Context
// ============================================================================

type TabsVariant = "underline" | "pill";
type TabsSize = "sm" | "md";

interface TabsContextValue {
  variant: TabsVariant;
  size: TabsSize;
  /**
   * Web: what each trigger's and panel's id is built on (`tabIds`); `null` on
   * native, where the primitive links them, and outside a `Tabs`.
   *
   * The web primitive would write Radix's `useId()` values, and under Expo
   * Router the ones React holds after hydration are not the ones in the server
   * HTML: a panel mounted by a later tab change got an `id` and an
   * `aria-labelledby` its trigger did not carry. The kit's own (`useLinkedId`,
   * `undefined` through the hydration pass) replace them on both. An `id`,
   * `aria-controls` or `aria-labelledby` the caller passes wins over all of it.
   */
  linkedId: string | undefined | null;
  /**
   * Web: which triggers and panels are in the document, keyed by tab value.
   * A trigger gets `aria-controls` only while its panel is there, and each
   * half names the other by the id it really has. `null` where `linkedId` is.
   */
  links: LinkRegistry | null;
  /** The values of the disabled triggers, which the root never selects. */
  disabledValues: Set<string>;
}

const TabsContext = React.createContext<TabsContextValue>({
  variant: "underline",
  size: "md",
  linkedId: null,
  links: null,
  disabledValues: new Set(),
});

/** One tab's trigger and panel ids, or neither through the hydration pass. */
function tabIds(linkedId: string | undefined, value: string) {
  if (linkedId === undefined) return { triggerId: undefined, panelId: undefined };
  const token = idToken(value);
  return { triggerId: `${linkedId}-trigger-${token}`, panelId: `${linkedId}-panel-${token}` };
}

function useTabsContext() {
  return React.use(TabsContext);
}

// ============================================================================
// Tabs Root
// ============================================================================

export interface TabsProps extends TabsPrimitive.RootProps {
  variant?: TabsVariant;
  size?: TabsSize;
}

function TabsRoot({
  variant = "underline",
  size = "md",
  children,
  onValueChange,
  ...props
}: TabsProps) {
  const webLinkedId = useLinkedId();
  const webLinks = useLinkRegistry();
  const linkedId = Platform.OS === "web" ? webLinkedId : null;
  const links = Platform.OS === "web" ? webLinks : null;
  const [disabledValues] = React.useState(() => new Set<string>());
  const contextValue = React.useMemo(
    () => ({ variant, size, linkedId, links, disabledValues }),
    [variant, size, linkedId, links, disabledValues],
  );
  return (
    <TabsContext.Provider value={contextValue}>
      <TabsPrimitive.Root
        {...props}
        // Web: the primitive disables the pressable but does not tell Radix,
        // which selects a tab on mouse down, on focus and on Space or Enter.
        // Every one of those ends here.
        onValueChange={(next) => {
          if (!disabledValues.has(next)) onValueChange(next);
        }}
      >
        {children}
      </TabsPrimitive.Root>
    </TabsContext.Provider>
  );
}

// ============================================================================
// TabsList
// ============================================================================

export interface TabsListProps extends TabsPrimitive.ListProps {
  style?: StyleProp<ViewStyle>;
}

function TabsList({ style, children, ...props }: TabsListProps) {
  const { theme } = useTheme();
  const { variant } = useTabsContext();

  const listStyle: ViewStyle = variant === "pill"
    ? {
      flexDirection: "row",
      backgroundColor: theme.colors.muted,
      borderRadius: spacing.radiusMd,
      padding: 2,
      borderWidth: 1,
      borderColor: theme.colors.border,
    }
    : { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: theme.colors.border };

  return (
    <TabsPrimitive.List
      style={StyleSheet.flatten([listStyle, style])}
      {...props}
    >
      {children}
    </TabsPrimitive.List>
  );
}

// ============================================================================
// TabsTrigger
// ============================================================================

export interface TabsTriggerProps extends TabsPrimitive.TriggerProps {
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}

function TabsTrigger({ icon, style, children, value, ...props }: TabsTriggerProps) {
  const { theme, getShadowStyle, getFocusRingStyle } = useTheme();
  const { variant, size, linkedId, links, disabledValues } = useTabsContext();
  const sizeConfig = SIZE_CONFIGS[size];
  const reduceMotion = useReducedMotion();
  const isDisabled = props.disabled ?? false;

  // Determine selected state by comparing trigger value with root value
  const rootContext = TabsPrimitive.useRootContext();
  const isSelected = rootContext.value === value;
  const ids = linkedId === null ? null : tabIds(linkedId, value);
  const own = props as LinkAttributes;
  useLinkedHalf(links, "trigger", value, own.id);

  React.useEffect(() => {
    if (!isDisabled) return;
    disabledValues.add(value);
    return () => {
      disabledValues.delete(value);
    };
  }, [isDisabled, value, disabledValues]);

  const activeOpacity = useAnimatedValue(isSelected ? 1 : 0);

  React.useEffect(() => {
    Animated.timing(activeOpacity, {
      toValue: isSelected ? 1 : 0,
      duration: reduceMotion ? 0 : 200,
      useNativeDriver: shouldUseNativeDriver,
    }).start();
  }, [isSelected, reduceMotion, activeOpacity]);

  const textColor = isSelected && !isDisabled ? theme.colors.foreground : theme.colors.mutedForeground;

  const focusRingStyle = getFocusRingStyle();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: isDisabled,
    scaleTo: 0.97,
    haptic: false,
    reducedMotionOpacity: true,
  });

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();

  const triggerBaseStyle: ViewStyle = {
    // The wrapper below shares the list's width (`flex: 1` on the row axis);
    // the trigger only fills it. `flex: 1` here would act on the wrapper's
    // column axis, where a 0% basis in an indefinite-height parent collapses
    // the trigger to its text (16px tall on web, under the 36px it declares).
    alignSelf: "stretch",
    // Allow the trigger to shrink below its content's intrinsic width so long
    // labels are constrained to the trigger's flex share (and can ellipsize)
    // instead of overflowing and clipping at the screen edge.
    minWidth: 0,
    // `minHeight`: a label scaled up by the system text size grows the
    // trigger instead of clipping. Native triggers are the touch target (44 pt
    // iOS, 48 dp Android); web keeps the compact 32/36.
    minHeight: Platform.OS === "web" ? sizeConfig.height : spacing.touchTarget,
    paddingHorizontal: Platform.OS === "web" && size === "md" ? (NARROW_MD_PADDING as any) : sizeConfig.paddingHorizontal,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    opacity: isDisabled ? 0.5 : 1,
    ...(Platform.OS === "web" && { cursor: isDisabled ? "default" : "pointer", outlineStyle: "none" } as any),
  };

  const pillActiveStyle: ViewStyle = isSelected && variant === "pill" ? {
    backgroundColor: raisedSelectionFill(theme),
    borderRadius: spacing.radiusSm,
    ...getShadowStyle("subtle"),
  } : {};

  return (
    <TextColorContext.Provider value={textColor}>
      <TextClassContext.Provider value="">
        <Animated.View style={[{ flex: 1, minWidth: 0 }, scaleStyle]}>
        <TabsPrimitive.Trigger
          value={value}
          {...props}
          {...webCollectionItem(props)}
          // Web: the kit's ids, over the ones Radix passes down (see
          // `TabsContextValue.linkedId`), and the caller's over the kit's.
          // `aria-controls` names the panel only while one is in the document.
          {...(ids && links && {
            id: own.id ?? ids.triggerId,
            "aria-controls": own["aria-controls"] ?? controlledId(links, value, ids.panelId),
            suppressHydrationWarning: true,
          })}
          onPressIn={pressHandlers.onPressIn}
          onPressOut={pressHandlers.onPressOut}
          onFocus={showFocusRing}
          onBlur={hideFocusRing}
          style={StyleSheet.flatten([
            triggerBaseStyle,
            pillActiveStyle,
            style,
            // Last, so a caller's `boxShadow` cannot take the ring away. On web
            // the arrow keys stop on a disabled tab too, so it shows there.
            focused && (Platform.OS === "web" || !isDisabled) && focusRingStyle,
          ])}
        >
          <View style={triggerContentStyles.container}>
            {icon && (
              <Icon
                name={icon}
                size={sizeConfig.iconSize}
                color={textColor}
                decorative
              />
            )}
            {/* Children render as-is. For text content, use the explicit
                <TabsTrigger.Text> subcomponent so it picks up the trigger's
                font size and color, instead of a runtime `typeof` check. */}
            {children as React.ReactNode}
          </View>
          {variant === "underline" && (
            <Animated.View
              style={[
                {
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  height: 2,
                  backgroundColor: theme.colors.foreground,
                },
                { opacity: activeOpacity },
              ]}
            />
          )}
        </TabsPrimitive.Trigger>
        </Animated.View>
      </TextClassContext.Provider>
    </TextColorContext.Provider>
  );
}

/**
 * TabsTrigger.Text
 * Label text for a TabsTrigger. Reads the tab size from context and applies the
 * matching font size, so callers state their intent explicitly instead of
 * relying on the trigger to inspect `typeof children`. Text color is inherited
 * from the trigger via TextColorContext.
 *
 * ```tsx
 * <Tabs.Trigger value="account">
 *   <Tabs.Trigger.Text>Account</Tabs.Trigger.Text>
 * </Tabs.Trigger>
 * ```
 */
function TabsTriggerText({ style, numberOfLines = 1, ...props }: React.ComponentProps<typeof StyledText>) {
  const { size } = useTabsContext();
  const { fontSize } = SIZE_CONFIGS[size];
  return (
    <StyledText
      selectable={false}
      // At the largest text sizes the labels were cut to a letter. Shrinking them
      // to fit is no way out: React Native ignores `minimumFontScale`, down to 4 pt.
      maxFontSizeMultiplier={MAX_LABEL_SCALE}
      numberOfLines={numberOfLines}
      style={[{ fontSize, flexShrink: 1 }, style]}
      {...props}
    />
  );
}

// ============================================================================
// TabsContent
// ============================================================================

export interface TabsContentProps extends TabsPrimitive.ContentProps {
  style?: StyleProp<ViewStyle>;
}

function TabsContent({ style, children, ...props }: TabsContentProps) {
  const { linkedId, links } = useTabsContext();
  const { value: selected } = TabsPrimitive.useRootContext();
  const ids = linkedId === null ? null : tabIds(linkedId, props.value);
  const own = props as LinkAttributes;
  return (
    <>
      <TabsPrimitive.Content
        style={StyleSheet.flatten([{ marginTop: spacing.md }, style])}
        {...props}
        // Web: the kit's ids, over Radix's (see `TabsContextValue.linkedId`),
        // and the caller's over the kit's. `aria-labelledby` names the trigger
        // by the id it really has, once there is one.
        {...(ids && links && {
          id: own.id ?? ids.panelId,
          "aria-labelledby": own["aria-labelledby"] ?? labellingId(links, props.value, ids.triggerId),
          suppressHydrationWarning: true,
        })}
      >
        {children}
      </TabsPrimitive.Content>
      {/* Mounted only while the panel element is: the primitive renders
          nothing for a tab that is not selected. Beside the panel, not in it:
          `asChild` takes exactly one child, the caller's. */}
      {links && selected === props.value && (
        <LinkedHalf registry={links} half="panel" linkKey={props.value} ownId={own.id} />
      )}
    </>
  );
}

// ============================================================================
// Styles
// ============================================================================

const triggerContentStyles = /*#__PURE__*/ StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    // Shrink with the trigger (paired with the trigger's minWidth:0) so a long
    // label ellipsizes rather than forcing the trigger wider than its share.
    flexShrink: 1,
    minWidth: 0,
  },
});

// ============================================================================
// Compound Export
// ============================================================================

const TabsTriggerCompound = Object.assign(TabsTrigger, {
  Text: TabsTriggerText,
});

const Tabs = Object.assign(TabsRoot, {
  List: TabsList,
  Trigger: TabsTriggerCompound,
  Content: TabsContent,
});

export {
  Tabs,
  TabsList,
  TabsTriggerCompound as TabsTrigger,
  TabsTriggerText,
  TabsContent,
};

export type {
  TabsVariant,
  TabsSize,
};
