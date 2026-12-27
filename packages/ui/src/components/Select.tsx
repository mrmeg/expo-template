import * as React from "react";
import {
  Animated,
  type GestureResponderEvent,
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  type TextStyle,
  View,
} from "react-native";
import { Icon } from "./Icon";
import { TextClassContext, TextColorContext, TextSelectabilityContext } from "./StyledText.context";
import { useTheme } from "../hooks/useTheme";
import { useOverlayEdge } from "../hooks/useOverlayEdge";
import { shapeRadius, useShape } from "../hooks/useShape";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { spacing } from "../constants/spacing";
import { interaction } from "../constants/interaction";
import { durations, easings } from "../constants/motion";
import { useFontStyle } from "../hooks/useFontStyle";
import { useScalePress } from "../hooks/useScalePress";
import { usePresence } from "../hooks/usePresence";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useFloatingOverlay } from "../lib/floatingOverlayRegistry";
import { keepMovedFocus } from "../lib/typingFocus";
import { MotionView, type MotionStyle } from "../lib/MotionView";
import { useMenuItemHighlight } from "../lib/menuItemHighlight";
import { verticalSlopFor } from "../lib/webHitTarget";
import { useBottomSheetPortalContainer } from "./bottomSheetPortal";
import * as SelectPrimitive from "./overlayPrimitives/select";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Platform-specific overlay
const FullWindowOverlay = Platform.OS === "ios" ? RNFullWindowOverlay : React.Fragment;

/** `Select`'s own `disabled`. The engines keep it from their trigger, which opened all the same. */
const SelectDisabledContext = React.createContext(false);

type SelectRootProps = React.ComponentProps<typeof SelectPrimitive.Root>;

/** The value each engine shows the placeholder for: `""` to Radix, `null` to the native one. */
const NOTHING_CHOSEN = (Platform.OS === "web" ? { value: "", label: "" } : null) as SelectRootProps["value"];

/**
 * SelectRoot Component
 * Manages select state and provides context for trigger and content
 */
function SelectRoot({ disabled = false, value, defaultValue, ...props }: SelectRootProps) {
  // `undefined` is also how a chosen value is cleared. The engines read it as
  // "keeps its own value" and went back to the first choice ever made, so once a
  // value has been given, no value is passed on as one.
  const [controlled, setControlled] = React.useState(value !== undefined);
  if (value !== undefined && !controlled) setControlled(true);
  return (
    <SelectDisabledContext.Provider value={disabled}>
      <SelectPrimitive.Root
        disabled={disabled}
        value={value ?? (controlled ? NOTHING_CHOSEN : undefined)}
        // From the start on web: Radix warns when a value appears where there was none.
        defaultValue={defaultValue ?? (Platform.OS === "web" ? NOTHING_CHOSEN : undefined)}
        {...props}
      />
    </SelectDisabledContext.Provider>
  );
}

/**
 * Size variants for SelectTrigger
 */
type SelectSize = "sm" | "md" | "lg";

const SIZE_CONFIGS: Record<
  SelectSize,
  {
    height: number;
    fontSize: number;
    paddingHorizontal: number;
  }
> = {
  sm: {
    height: 32,
    fontSize: 12,
    paddingHorizontal: spacing.sm,
  },
  md: {
    height: 36,
    fontSize: 14,
    paddingHorizontal: spacing.inputPadding,
  },
  lg: {
    height: 40,
    fontSize: 14,
    paddingHorizontal: spacing.md,
  },
};

const MISSING_LABEL_WARNING =
  "SelectTrigger: pass `accessibilityLabel`, the name of the field. Without one a screen reader " +
  "says only the chosen value, and on web that this is a button.";

/** Handlers the engine puts on the trigger's element, which a `Pressable`'s types leave out. */
type EngineTriggerProps = PressableProps & {
  onClick?: (event: GestureResponderEvent) => void;
  onTouchStart?: (event: GestureResponderEvent) => void;
};

/**
 * Web: the element the engine draws its trigger on.
 *
 * The engine opens the list on `touchstart`, so a finger that landed on a
 * `Select` to scroll the page opened it and the page stayed where it was. That
 * handler is dropped here. Radix's own opens it on a tap: it listens for the
 * click, which react-native-web hands to `onPress`.
 */
function WebTriggerElement({
  onTouchStart: _opensTheList,
  callerTouchStart,
  onClick,
  onPress,
  ...props
}: EngineTriggerProps & { callerTouchStart: EngineTriggerProps["onTouchStart"] }) {
  return (
    <Pressable
      {...props}
      onTouchStart={callerTouchStart}
      onPress={(event) => {
        onPress?.(event);
        // A key press also ends here, and the engine has already answered it.
        if ((event as unknown as { type: string }).type === "click") onClick?.(event);
      }}
    />
  );
}

/**
 * SelectTrigger Component
 * Shows the current value and a chevron-down icon
 * Supports sm/md/lg sizes and error state
 *
 * Give it an `accessibilityLabel` that names the field: on web it is then a
 * combobox to a screen reader, and on every platform its name and value are read.
 */
type SelectTriggerProps = SelectPrimitive.TriggerProps & {
  size?: SelectSize;
  /**
   * A red edge, and `aria-invalid` on web. On iOS and Android say what is wrong
   * in text of your own.
   */
  error?: boolean;
};

function SelectTrigger({
  size = "md",
  error = false,
  children,
  style: styleOverride,
  disabled: triggerDisabled,
  ...props
}: SelectTriggerProps) {
  const disabled = React.useContext(SelectDisabledContext) || !!triggerDisabled;
  const { value } = SelectPrimitive.useRootContext();
  const { theme, getFocusRingStyle } = useTheme();
  const inputShape = useShape("input");
  const sizeConfig = SIZE_CONFIGS[size];
  const focusRingStyle = getFocusRingStyle();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled,
    scaleTo: 0.97,
    haptic: false,
    reducedMotionOpacity: true,
  });

  const { focused, onFocus: showFocusRing, onBlur: hideFocusRing } = useFocusVisible();
  // Native: the drawn box keeps its 32/36/40 height; vertical slop reaches the
  // touch target, as TextInput's surface does. Web ignores `hitSlop`.
  const slop = verticalSlopFor(sizeConfig.height);

  const labeled = !!(
    (props.accessibilityLabel ?? props["aria-label"])?.trim() ||
    props.accessibilityLabelledBy ||
    props["aria-labelledby"]
  );
  const warned = React.useRef(false);
  React.useEffect(() => {
    if (!__DEV__ || labeled || warned.current) return;
    warned.current = true;
    console.warn(MISSING_LABEL_WARNING);
  }, [labeled]);

  const content = (
    <TextColorContext.Provider value={theme.colors.text}>
      <TextSelectabilityContext.Provider value={false}>
        {typeof children === "function" ? null : children}
        <Icon
          name="chevron-down"
          size={16}
          color={theme.colors.mutedForeground}
        />
      </TextSelectabilityContext.Provider>
    </TextColorContext.Provider>
  );

  return (
    <Animated.View style={scaleStyle}>
      <SelectPrimitive.Trigger
        disabled={disabled}
        // A label replaces the text inside, which is the value, so say that too.
        {...(Platform.OS !== "web" && labeled && value ? { accessibilityValue: { text: value.label } } : null)}
        // The error is otherwise a border color. React Native has no such state.
        {...(Platform.OS === "web" && error ? { "aria-invalid": true } : null)}
        {...props}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        onFocus={showFocusRing}
        onBlur={hideFocusRing}
        hitSlop={props.hitSlop ?? (slop > 0 ? { top: slop, bottom: slop } : undefined)}
        style={{
          ...styles.trigger,
          ...shapeRadius(inputShape),
          // Grows with the label at large text sizes instead of clipping it.
          minHeight: sizeConfig.height,
          paddingHorizontal: sizeConfig.paddingHorizontal,
          borderColor: error ? theme.colors.destructive : theme.colors.input,
          backgroundColor: theme.colors.background,
          ...(Platform.OS === "web" && {
            cursor: disabled ? "not-allowed" : ("pointer" as any),
            outlineStyle: "none" as any,
            userSelect: "none" as any,
          }),
          ...(disabled && { opacity: interaction.disabledOpacity }),
          ...(styleOverride && typeof styleOverride !== "function"
            ? StyleSheet.flatten(styleOverride)
            : {}),
          // Last, so a caller's `boxShadow` cannot take the ring away.
          ...(focused && !disabled ? focusRingStyle : null),
        }}
        {...(Platform.OS === "web" ? { asChild: true, onTouchStart: undefined } : null)}
      >
        {Platform.OS === "web" ? (
          <WebTriggerElement
            callerTouchStart={props.onTouchStart}
            // A button is named by its content and a combobox is not: its content
            // is its value. So with no label it stays a button, and keeps a name.
            {...(labeled ? { role: "combobox" as const } : { "aria-autocomplete": undefined })}
          >
            {content}
          </WebTriggerElement>
        ) : (
          content
        )}
      </SelectPrimitive.Trigger>
    </Animated.View>
  );
}

/**
 * SelectValue Component
 * Displays the selected value text or placeholder
 */
type SelectValueProps = SelectPrimitive.ValueProps & {
  size?: SelectSize;
};

function SelectValue({
  size = "md",
  placeholder,
  style: styleOverride,
  ...props
}: SelectValueProps) {
  const { theme } = useTheme();
  const font = useFontStyle("regular");
  const style: TextStyle = {
    ...font,
    fontSize: SIZE_CONFIGS[size].fontSize,
    color: theme.colors.text,
    // Grows to fill a stretched trigger, and keeps its own width in a
    // content-sized one (a toolbar): `flex: 1` has a zero basis, which
    // collapsed the label there and left a bare chevron.
    flexGrow: 1,
    flexShrink: 1,
    userSelect: "none",
    ...(styleOverride && typeof styleOverride !== "function"
      ? StyleSheet.flatten(styleOverride)
      : {}),
  };
  if (Platform.OS !== "web") return <SelectPrimitive.Value placeholder={placeholder} {...props} style={style} />;

  // Radix draws a bare `<span>` and drops its style, so the text took the
  // browser's font, size and color. It inherits them from this instead, and so
  // does the chosen item's text, which Radix moves in here (`DefaultItemText`).
  // The caller's props go on it too: a `<span>` knows no `numberOfLines`.
  const { children, asChild: _asChild, ...textProps } = props;
  return (
    <Text {...textProps} style={style}>
      <SelectPrimitive.Value placeholder={placeholder}>{children}</SelectPrimitive.Value>
    </Text>
  );
}

/**
 * SelectContent Component
 * Dropdown overlay following the DropdownMenu.Content pattern
 * Uses portal + FullWindowOverlay on iOS, React.Fragment on other platforms
 *
 * Fades in, and the card scales from 0.98. On native it also fades out: the
 * portal, overlay and content are force-mounted and rendered while
 * `usePresence` keeps them, and the fading layer's own transition-end
 * unmounts them. Web leaves at once: Radix Select has no `forceMount` (the
 * primitive's web parts drop it) and moves closed content into a detached
 * fragment, where the selected item's text still portals into the trigger's
 * value. Web therefore keeps the portal rendered while closed, as before.
 */
type SelectContentProps = SelectPrimitive.ContentProps & {
  portalHost?: string;
};

function SelectContent({
  side,
  align = "start",
  sideOffset = 4,
  portalHost,
  style: styleOverride,
  children,
  onCloseAutoFocus,
  ...props
}: SelectContentProps) {
  const { theme } = useTheme();
  const overlayEdge = useOverlayEdge();
  const insets = useSafeAreaInsets();
  const { open, onOpenChange } = SelectPrimitive.useRootContext();
  const reduceMotion = useReducedMotion();
  const { mounted, shown, onTransitionEnd } = usePresence(open, reduceMotion ? 0 : durations.fast);
  useFloatingOverlay(open, () => onOpenChange(false));
  const isWeb = Platform.OS === "web";
  const sheetContainer = useBottomSheetPortalContainer();

  if (!mounted && !isWeb) {
    return null;
  }

  const shadowStyle = StyleSheet.flatten(overlayEdge("soft"));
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
  // As in DropdownMenu.tsx: the primitive Content renders through `asChild`
  // onto a `MotionView`, so the card itself scales; the primitive's native
  // Content already claims touches, and that carries over. A caller's own
  // `asChild` child is the card instead, unscaled.
  const scalesCard = !props.asChild;

  return (
    <SelectPrimitive.Portal
      forceMount
      hostName={portalHost}
      {...(isWeb && sheetContainer ? { container: sheetContainer } : null)}
    >
      <FullWindowOverlay>
        <SelectPrimitive.Overlay
          forceMount
          // Native: see `useNativeClose`. While closing the overlay takes no
          // touches, so the screen underneath (behind `FullWindowOverlay` on
          // iOS) takes them instead.
          {...(isWeb ? null : { closeOnPress: false, onPress: () => onOpenChange(false) })}
          style={isWeb ? undefined : [StyleSheet.absoluteFill, !open && styles.inert]}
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
            <TextColorContext.Provider value={theme.colors.popoverForeground}>
              <TextClassContext.Provider value="">
                <TextSelectabilityContext.Provider value={false}>
                  <SelectPrimitive.Content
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
                    {scalesCard ? <MotionView style={cardMotion}>{children}</MotionView> : children}
                  </SelectPrimitive.Content>
                </TextSelectabilityContext.Provider>
              </TextClassContext.Provider>
            </TextColorContext.Provider>
          </MotionView>
        </SelectPrimitive.Overlay>
      </FullWindowOverlay>
    </SelectPrimitive.Portal>
  );
}

/**
 * Native: an item closes the select through `onOpenChange` alone. The
 * primitive's own `closeOnPress` clears the trigger position and content
 * layout first, and its Portal renders nothing without a trigger position, so
 * the list vanished instead of animating out. The position stays until the
 * next open measures the trigger again; the Content's unmount clears the
 * layout. Web closes through Radix, unchanged.
 */
function useNativeClose(closeOnPress: boolean | undefined, onPress: SelectPrimitive.ItemProps["onPress"]) {
  const { onOpenChange } = SelectPrimitive.useRootContext();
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

/**
 * SelectItem Component
 * Individual option in the select dropdown
 * Shows a check icon on the left when selected
 */
type SelectItemProps = SelectPrimitive.ItemProps;

function SelectItem({
  children,
  style: styleOverride,
  closeOnPress,
  onPress,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  ...props
}: SelectItemProps) {
  const { theme } = useTheme();
  const { open } = SelectPrimitive.useRootContext();
  const close = useNativeClose(closeOnPress, onPress);
  // Render custom element/array children when provided; otherwise fall back to
  // the default ItemText driven by the required `label` prop. Discriminating on
  // "is this a renderable node?" keeps the API explicit without switching on the
  // primitive type of children.
  const hasCustomChildren = React.isValidElement(children) || Array.isArray(children);
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!props.disabled,
    scaleTo: interaction.pressedScale,
    haptic: false,
  });
  // On web the primitive's item is a Radix `div` that forwards every prop to
  // the DOM, so RN press handlers would land there as unknown attributes
  // ("Unknown event handler property onPressIn"); focus and blur are DOM
  // events and carry the highlight. Native renders a Pressable and keeps the
  // press scale, with the highlighted fill while pressed.
  const highlight = useMenuItemHighlight({
    open,
    disabled: props.disabled,
    onFocus,
    onBlur,
    onPressIn,
    onPressOut,
    press: Platform.OS === "web" ? null : pressHandlers,
  });

  return (
    <TextClassContext.Provider value="">
      <Animated.View style={scaleStyle}>
      <SelectPrimitive.Item
        {...props}
        {...close}
        {...highlight.handlers}
        style={{
          ...styles.item,
          ...(highlight.highlighted && { backgroundColor: theme.colors.muted }),
          ...(Platform.OS === "web" && {
            cursor: props.disabled ? "not-allowed" : ("pointer" as any),
            outlineStyle: "none" as any,
            userSelect: "none" as any,
          }),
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
          <SelectPrimitive.ItemIndicator>
            <Icon
              name="check"
              size={16}
              color={theme.colors.accent}
              {...(Platform.OS === "web" && { style: { pointerEvents: "none" as any } })}
            />
          </SelectPrimitive.ItemIndicator>
        </View>
        <TextSelectabilityContext.Provider value={false}>
          {hasCustomChildren ? (
            <>
              {children}
              {/* Radix fills the trigger, and names the option, from its own
                  item text only: without one the trigger went blank. */}
              {Platform.OS === "web" && (
                <Text style={styles.unseen}>
                  <SelectPrimitive.ItemText />
                </Text>
              )}
            </>
          ) : (
            <DefaultItemText />
          )}
        </TextSelectabilityContext.Provider>
      </SelectPrimitive.Item>
      </Animated.View>
    </TextClassContext.Provider>
  );
}

/** The item's `label`. On web the style is on a parent: see `SelectValue`. */
function DefaultItemText() {
  const { theme } = useTheme();
  const style: TextStyle = {
    ...useFontStyle("regular"),
    color: theme.colors.popoverForeground,
    fontSize: 14,
    lineHeight: 20,
  };
  if (Platform.OS !== "web") return <SelectPrimitive.ItemText style={style} />;
  return (
    <Text style={style}>
      <SelectPrimitive.ItemText />
    </Text>
  );
}

/**
 * SelectGroup Component
 * Groups related select items together
 */
type SelectGroupProps = SelectPrimitive.GroupProps;

function SelectGroup({
  style: styleOverride,
  ...props
}: SelectGroupProps) {
  return (
    <SelectPrimitive.Group
      {...props}
      style={{
        ...(styleOverride && typeof styleOverride !== "function"
          ? StyleSheet.flatten(styleOverride)
          : {}),
      }}
    />
  );
}

/**
 * SelectLabel Component
 * Label for a group of select items
 */
type SelectLabelProps = SelectPrimitive.LabelProps;

function SelectLabel({
  style: styleOverride,
  ...props
}: SelectLabelProps) {
  const { theme } = useTheme();
  const font = useFontStyle("medium");

  return (
    <SelectPrimitive.Label
      {...props}
      style={{
        paddingHorizontal: spacing.sm,
        paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
        ...font,
        fontSize: 14,
        color: theme.colors.popoverForeground,
        userSelect: "none",
        ...(styleOverride && typeof styleOverride !== "function"
          ? StyleSheet.flatten(styleOverride)
          : {}),
      }}
    />
  );
}

/**
 * SelectSeparator Component
 * Visual divider between select item groups
 */
type SelectSeparatorProps = SelectPrimitive.SeparatorProps;

function SelectSeparator({
  style: styleOverride,
  ...props
}: SelectSeparatorProps) {
  const { theme } = useTheme();

  return (
    <SelectPrimitive.Separator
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

const styles = /*#__PURE__*/ StyleSheet.create({
  // Overlay layer: covers the screen without swallowing touches (style, not the
  // deprecated `pointerEvents` prop).
  passThrough: { pointerEvents: "box-none" },
  // A list animating out takes no touches, so the screen underneath does.
  inert: { pointerEvents: "none" },
  unseen: { display: "none" },
  // Keeps the fading layer above a sheet panel (`z-index: 1`) inside a `<dialog>`.
  webLayer: { zIndex: 50 },
  trigger: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
  },
  item: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: spacing.radiusSm,
    paddingVertical: Platform.select({ web: spacing.xs, default: spacing.sm }),
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    // Native rows reach the touch target (44 pt iOS, 48 dp Android); web keeps
    // its compact pointer rows.
    ...Platform.select({ web: null, default: { minHeight: spacing.touchTarget } }),
    backgroundColor: "transparent",
  },
});

type SelectComponent = typeof SelectRoot & {
  Trigger: typeof SelectTrigger;
  Value: typeof SelectValue;
  Content: typeof SelectContent;
  Item: typeof SelectItem;
  Group: typeof SelectGroup;
  Label: typeof SelectLabel;
  Separator: typeof SelectSeparator;
};

/**
 * Select Component with Sub-components
 * Properly typed interface for dot notation access (e.g., Select.Trigger).
 * The annotation is what keeps declaration emit portable — see Dialog.tsx (TS2883).
 */
const Select: SelectComponent = Object.assign(SelectRoot, {
  Trigger: SelectTrigger,
  Value: SelectValue,
  Content: SelectContent,
  Item: SelectItem,
  Group: SelectGroup,
  Label: SelectLabel,
  Separator: SelectSeparator,
});

export {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
  SelectSeparator,
};

export type {
  SelectSize,
  SelectTriggerProps,
  SelectValueProps,
  SelectContentProps,
  SelectItemProps,
  SelectGroupProps,
  SelectLabelProps,
  SelectSeparatorProps,
};
