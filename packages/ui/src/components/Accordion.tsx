import { useEffect, useState } from "react";
import { Animated, Platform, Pressable, View, ViewStyle } from "react-native";
import { Icon } from "./Icon";
import { TextClassContext, TextSelectabilityContext } from "./StyledText.context";
import { useTheme } from "../hooks/useTheme";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useScalePress } from "../hooks/useScalePress";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useAnimatedValue } from "../lib/useAnimatedValue";
import { MotionView } from "../lib/MotionView";
import { useCollapse } from "../hooks/useCollapse";
import { durations } from "../constants/motion";
import { spacing } from "../constants/spacing";
import { shouldUseNativeDriver } from "../lib/animations";
import * as AccordionPrimitive from "@rn-primitives/accordion";

type BaseAccordionRootProps = Omit<React.ComponentProps<typeof View>, "style"> &
  React.RefAttributes<AccordionPrimitive.RootRef> & {
    disabled?: boolean;
    collapsible?: boolean;
    dir?: "ltr" | "rtl";
    orientation?: "vertical" | "horizontal";
    style?: ViewStyle;
  };

type WebSingleAccordionRootProps = BaseAccordionRootProps & {
  type: "single";
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string | undefined) => void;
};

type WebMultipleAccordionRootProps = BaseAccordionRootProps & {
  type: "multiple";
  defaultValue?: string[];
  value?: string[];
  onValueChange?: (value: string[]) => void;
};

type AccordionRootProps = WebSingleAccordionRootProps | WebMultipleAccordionRootProps;

function normalizeSingleValue(value: string | undefined): string {
  return value ?? "";
}

function denormalizeSingleValue(value: string): string | undefined {
  return value === "" ? undefined : value;
}

function normalizeMultipleValue(value: string[] | undefined): string[] {
  return value ?? [];
}

function WebSingleAccordionRoot(props: WebSingleAccordionRootProps) {
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value");
  const [uncontrolledValue, setUncontrolledValue] = useState(() =>
    normalizeSingleValue(props.defaultValue)
  );
  const normalizedValue = isControlled
    ? normalizeSingleValue(props.value)
    : uncontrolledValue;

  const handleValueChange = (nextValue: string | undefined) => {
    const normalizedNextValue = normalizeSingleValue(nextValue);

    if (!isControlled) {
      setUncontrolledValue(normalizedNextValue);
    }

    props.onValueChange?.(denormalizeSingleValue(normalizedNextValue));
  };

  const {
    children,
    style,
    type: _type,
    defaultValue: _defaultValue,
    onValueChange: _onValueChange,
    value: _value,
    ...rootProps
  } = props;

  return (
    <AccordionPrimitive.Root
      {...(rootProps as any)}
      type="single"
      value={normalizedValue}
      onValueChange={handleValueChange}
      asChild={false}>
      <View style={style}>
        {children}
      </View>
    </AccordionPrimitive.Root>
  );
}

function WebMultipleAccordionRoot(props: WebMultipleAccordionRootProps) {
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value");
  const [uncontrolledValue, setUncontrolledValue] = useState(() =>
    normalizeMultipleValue(props.defaultValue)
  );
  const normalizedValue = isControlled
    ? normalizeMultipleValue(props.value)
    : uncontrolledValue;

  const handleValueChange = (nextValue: string[]) => {
    const normalizedNextValue = normalizeMultipleValue(nextValue);

    if (!isControlled) {
      setUncontrolledValue(normalizedNextValue);
    }

    props.onValueChange?.(normalizedNextValue);
  };

  const {
    children,
    style,
    type: _type,
    defaultValue: _defaultValue,
    onValueChange: _onValueChange,
    value: _value,
    ...rootProps
  } = props;

  return (
    <AccordionPrimitive.Root
      {...(rootProps as any)}
      type="multiple"
      value={normalizedValue}
      onValueChange={handleValueChange}
      asChild={false}>
      <View style={style}>
        {children}
      </View>
    </AccordionPrimitive.Root>
  );
}

function WebAccordionRoot(props: AccordionRootProps) {
  if (props.type === "multiple") {
    return <WebMultipleAccordionRoot {...props} />;
  }

  return <WebSingleAccordionRoot {...props} />;
}

/**
 * Accordion Root Component
 * Container for accordion items with support for single or multiple open items
 *
 * Usage:
 * <Accordion type="single" collapsible>
 *   <AccordionItem value="item-1">
 *     <AccordionTrigger>Title</AccordionTrigger>
 *     <AccordionContent>Content</AccordionContent>
 *   </AccordionItem>
 * </Accordion>
 */
function Accordion({
  children,
  style,
  ...props
}: AccordionRootProps) {
  if (Platform.OS === "web" as any) {
    return (
      <WebAccordionRoot {...props} style={style}>
        {children}
      </WebAccordionRoot>
    );
  }

  return (
    <AccordionPrimitive.Root
      {...(props as AccordionPrimitive.RootProps)}
      asChild>
      <View style={style}>
        {children}
      </View>
    </AccordionPrimitive.Root>
  );
}

/**
 * Accordion Item Component
 * Individual accordion item with border styling
 */
function AccordionItem({
  children,
  value,
  style: styleOverride,
  ...props
}: AccordionPrimitive.ItemProps & React.RefAttributes<AccordionPrimitive.ItemRef>) {
  const { theme } = useTheme();

  return (
    <AccordionPrimitive.Item
      value={value}
      asChild
      {...props}>
      <View
        style={[
          {
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            overflow: "hidden",
          },
          // Spread array styles from primitives to prevent nested arrays on web
          ...(styleOverride && typeof styleOverride !== "function"
            ? (Array.isArray(styleOverride) ? styleOverride : [styleOverride])
            : []
          ),
        ]}>
        {children}
      </View>
    </AccordionPrimitive.Item>
  );
}

const Trigger = Platform.OS === "web" ? View : Pressable;

/**
 * Accordion Trigger Component
 * Clickable header that expands/collapses the content
 * Includes animated chevron icon
 */
function AccordionTrigger({
  children,
  style: styleOverride,
  disabled,
  ...props
}: AccordionPrimitive.TriggerProps & {
  children?: React.ReactNode;
} & React.RefAttributes<AccordionPrimitive.TriggerRef>) {
  const { theme, getFocusRingStyle } = useTheme();
  const reduceMotion = useReducedMotion();
  const { isExpanded } = AccordionPrimitive.useItemContext();
  const rotation = useAnimatedValue(isExpanded ? 1 : 0);
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!disabled,
    scaleTo: 0.97,
    haptic: false,
    reducedMotionOpacity: true,
  });
  const focus = useFocusVisible();

  useEffect(() => {
    const target = isExpanded ? 1 : 0;
    Animated.timing(rotation, {
      toValue: target,
      duration: reduceMotion ? 0 : isExpanded ? 200 : 150,
      useNativeDriver: shouldUseNativeDriver,
    }).start();
  }, [isExpanded, reduceMotion, rotation]);

  const chevronStyle = {
    transform: [
      {
        rotate: rotation.interpolate({
          inputRange: [0, 1],
          outputRange: ["0deg", "180deg"],
        }),
      },
    ],
  };

  return (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <AccordionPrimitive.Header>
          <Animated.View style={scaleStyle}>
            <AccordionPrimitive.Trigger {...props} disabled={disabled} asChild>
              <Trigger
                onPressIn={pressHandlers.onPressIn}
                onPressOut={pressHandlers.onPressOut}
                onFocus={focus.onFocus}
                onBlur={focus.onBlur}
                style={[
                  {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: spacing.md,
                    borderRadius: spacing.radiusMd,
                    paddingVertical: spacing.smd,
                    // 12 + 20 + 12 is 44: enough on iOS, short of Android's
                    // 48 dp, so native rows also take the touch target.
                    ...(Platform.OS !== "web" && { minHeight: spacing.touchTarget }),
                    ...(Platform.OS === "web" && {
                      cursor: "pointer" as any,
                      userSelect: "none" as any,
                      outlineStyle: "none" as any,
                    }),
                  },
                  focus.focused && !disabled && getFocusRingStyle(),
                  // Spread array styles from primitives to prevent nested arrays on web
                  ...(styleOverride && typeof styleOverride !== "function"
                    ? (Array.isArray(styleOverride) ? styleOverride : [styleOverride])
                    : []
                  ),
                ]}>
                <>{children}</>
                <Animated.View style={chevronStyle}>
                  <Icon
                    name="chevron-down"
                    size={16}
                    color={theme.colors.textDim}
                    decorative
                  />
                </Animated.View>
              </Trigger>
            </AccordionPrimitive.Trigger>
          </Animated.View>
        </AccordionPrimitive.Header>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );
}

/**
 * Accordion Content Component
 * Expandable content area. Its height animates open and closed: a CSS
 * transition on web, Reanimated shared values on the UI thread on native
 * (`useCollapse` and `useCollapse.native`). `useCollapse` owns the stages, so
 * the primitive is always force-mounted; closed content unmounts once the
 * close has run, as before. A caller's `forceMount` keeps it mounted while
 * closed instead, clipped to height 0 and hidden from assistive tech.
 */
function AccordionContent({
  children,
  forceMount,
  style: styleOverride,
  ...props
}: AccordionPrimitive.ContentProps & React.RefAttributes<AccordionPrimitive.ContentRef>) {
  const { isExpanded } = AccordionPrimitive.useItemContext();
  const reduceMotion = useReducedMotion();
  const collapse = useCollapse(isExpanded, reduceMotion ? 0 : durations.normal, {
    keepMounted: !!forceMount,
  });

  if (!collapse.mounted) {
    return null;
  }

  return (
    <TextClassContext.Provider value="">
      <AccordionPrimitive.Content {...props} forceMount>
        <MotionView
          aria-hidden={!isExpanded}
          style={collapse.clipStyle}
          onTransitionEnd={collapse.onClipTransitionEnd}
        >
          <View
            onLayout={collapse.onContentLayout}
            style={[
              collapse.contentStyle,
              {
                paddingBottom: spacing.sm,
              },
              // Spread array styles from primitives to prevent nested arrays on web
              ...(styleOverride && typeof styleOverride !== "function"
                ? (Array.isArray(styleOverride) ? styleOverride : [styleOverride])
                : []
              ),
            ]}>
            {children}
          </View>
        </MotionView>
      </AccordionPrimitive.Content>
    </TextClassContext.Provider>
  );
}

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger };
