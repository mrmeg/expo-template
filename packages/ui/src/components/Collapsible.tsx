import * as React from "react";
import { Animated, Platform, StyleSheet, View } from "react-native";
import { TextClassContext, TextSelectabilityContext } from "./StyledText.context";
import { spacing } from "../constants/spacing";
import { useTheme } from "../hooks/useTheme";
import { useScalePress } from "../hooks/useScalePress";
import { useFocusVisible } from "../hooks/useFocusVisible";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useCollapse } from "../hooks/useCollapse";
import {
  controlledId,
  LinkedHalf,
  useLinkedId,
  useLinkRegistry,
  type LinkAttributes,
  type LinkRegistry,
} from "../hooks/useLinkedId";
import { durations } from "../constants/motion";
import { MotionView } from "../lib/MotionView";
import * as CollapsiblePrimitive from "@rn-primitives/collapsible";

/**
 * The root's open state, for `CollapsibleContent`. `@rn-primitives/collapsible`
 * keeps its own context private, so the kit's root owns the state (controlled
 * through `open`, or uncontrolled from `defaultOpen`), hands the primitive a
 * controlled `open`, and shares it here.
 *
 * `panelId` is the id the trigger's `aria-controls` and the content share on
 * web; `null` on native, where the primitive does not link them. The web
 * primitive would write Radix's `useId()` value, and under Expo Router the one
 * React holds after hydration is not the one in the server HTML, so content
 * that mounted on a later open got an id its trigger did not point at. The
 * kit's own (`useLinkedId`, `undefined` through the hydration pass) replaces
 * it on both. An `id` or `aria-controls` the caller passes wins over it.
 *
 * `links` says whether the content is in the document, and under which id:
 * the trigger gets `aria-controls` only while it is. `null` where `panelId`
 * is.
 */
type CollapsibleState = {
  open: boolean;
  panelId: string | undefined | null;
  links: LinkRegistry | null;
};

const CollapsibleStateContext = React.createContext<CollapsibleState | null>(null);

/** A Collapsible has one pair, so one key in its `LinkRegistry`. */
const PANEL = "";

function useCollapsibleState(): CollapsibleState {
  const state = React.useContext(CollapsibleStateContext);
  if (state === null) {
    throw new Error("CollapsibleContent must be rendered inside the kit's Collapsible");
  }
  return state;
}

/**
 * Collapsible Component (Root)
 * A wrapper component that provides expand/collapse functionality with smooth animations
 * Built on @rn-primitives/collapsible
 *
 * Usage:
 * ```tsx
 * const [open, setOpen] = useState(false);
 * <Collapsible open={open} onOpenChange={setOpen}>
 *   <CollapsibleTrigger>
 *     <SansSerifText>Toggle</SansSerifText>
 *   </CollapsibleTrigger>
 *   <CollapsibleContent>
 *     <SansSerifText>Content that expands and collapses</SansSerifText>
 *   </CollapsibleContent>
 * </Collapsible>
 * ```
 */
type CollapsibleProps = CollapsiblePrimitive.RootProps;

function Collapsible({
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: CollapsibleProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : uncontrolledOpen;
  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (!controlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [controlled, onOpenChange],
  );
  const linkedId = useLinkedId();
  const webLinks = useLinkRegistry();
  const panelId = Platform.OS === "web" ? linkedId && `${linkedId}-panel` : null;
  const links = Platform.OS === "web" ? webLinks : null;
  const state = React.useMemo(() => ({ open, panelId, links }), [open, panelId, links]);

  return (
    <CollapsibleStateContext.Provider value={state}>
      <CollapsiblePrimitive.Root
        {...props}
        open={open}
        onOpenChange={handleOpenChange}
        asChild={Platform.OS !== "web"}
      >
        <View>{children}</View>
      </CollapsiblePrimitive.Root>
    </CollapsibleStateContext.Provider>
  );
}

/**
 * CollapsibleTrigger Component
 * The trigger button/element that toggles the collapsible state
 * Supports asChild pattern for custom trigger components
 *
 * Usage:
 * ```tsx
 * // Simple trigger
 * <CollapsibleTrigger>
 *   <SansSerifText>Click to expand</SansSerifText>
 * </CollapsibleTrigger>
 *
 * // With asChild (using Button)
 * <CollapsibleTrigger asChild>
 *   <Button preset="outline">
 *     <SansSerifText>Toggle</SansSerifText>
 *   </Button>
 * </CollapsibleTrigger>
 * ```
 */
type CollapsibleTriggerProps = CollapsiblePrimitive.TriggerProps;

function CollapsibleTrigger({ style: styleOverride, disabled, ...props }: CollapsibleTriggerProps) {
  const { theme, getFocusRingStyle } = useTheme();
  const { animatedStyle: scaleStyle, pressHandlers } = useScalePress({
    disabled: !!disabled,
    scaleTo: 0.97,
    haptic: false,
    reducedMotionOpacity: true,
  });
  const focus = useFocusVisible();
  // Not `useCollapsibleState`: the trigger has never needed the kit's root
  // (the primitive's is enough), so without one it keeps the primitive's link.
  const state = React.useContext(CollapsibleStateContext);

  return (
    <TextClassContext.Provider value="">
      <TextSelectabilityContext.Provider value={false}>
        <Animated.View style={scaleStyle}>
          <CollapsiblePrimitive.Trigger
            disabled={disabled}
            {...props}
            // Web: the content's id, over the one Radix passes down (see
            // `CollapsibleStateContext`), and only while the content is in
            // the document for `aria-controls` to point at. The caller's own
            // `aria-controls` wins.
            {...(state && state.panelId !== null && state.links && {
              "aria-controls":
                (props as LinkAttributes)["aria-controls"] ??
                controlledId(state.links, PANEL, state.panelId),
              suppressHydrationWarning: true,
            })}
            onPressIn={pressHandlers.onPressIn}
            onPressOut={pressHandlers.onPressOut}
            onFocus={focus.onFocus}
            onBlur={focus.onBlur}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingVertical: spacing.sm,
              // Native: the row is at least the touch target (44 pt iOS,
              // 48 dp Android). Web keeps its compact pointer row.
              ...(Platform.OS !== "web" && { minHeight: spacing.touchTarget }),
              borderRadius: spacing.radiusSm,
              ...(Platform.OS === "web" && {
                cursor: "pointer" as any,
                outlineStyle: "none" as any,
                userSelect: "none" as any,
              }),
              ...(styleOverride && typeof styleOverride !== "function"
                ? StyleSheet.flatten(styleOverride)
                : {}),
              // Last, so a caller's `boxShadow` cannot take the ring away.
              ...(focus.focused && !disabled ? getFocusRingStyle() : null),
            }}
          />
        </Animated.View>
      </TextSelectabilityContext.Provider>
    </TextClassContext.Provider>
  );
}

/**
 * CollapsibleContent Component
 * The content that expands and collapses. Its height animates open and
 * closed: a CSS transition on web, Reanimated shared values on the UI thread
 * on native (`useCollapse` and `useCollapse.native`). Closed content unmounts
 * once the close has run, unless `forceMount` keeps it.
 *
 * Usage:
 * ```tsx
 * <CollapsibleContent>
 *   <View>
 *     <SansSerifText>This content will animate in and out</SansSerifText>
 *   </View>
 * </CollapsibleContent>
 * ```
 */
type CollapsibleContentProps = Omit<CollapsiblePrimitive.ContentProps, "forceMount"> & {
  /**
   * Keep the content mounted while closed: clipped to height 0 and hidden
   * from assistive tech, instead of unmounted once the close has run.
   * Default: false.
   */
  forceMount?: boolean;
};

function CollapsibleContent({
  forceMount,
  style: styleOverride,
  children,
  ...props
}: CollapsibleContentProps) {
  const { open, panelId, links } = useCollapsibleState();
  const ownId = (props as LinkAttributes).id;
  const reduceMotion = useReducedMotion();
  const collapse = useCollapse(open, reduceMotion ? 0 : durations.normal, {
    keepMounted: !!forceMount,
  });

  if (!collapse.mounted) {
    return null;
  }

  return (
    <TextClassContext.Provider value="">
      {/* Always force-mounted: `useCollapse` decides when the content goes. */}
      <CollapsiblePrimitive.Content
        {...props}
        // Web: the kit's panel id, over Radix's (see `CollapsibleStateContext`),
        // and the caller's over the kit's.
        {...(panelId !== null && { id: ownId ?? panelId, suppressHydrationWarning: true })}
        forceMount
      >
        {/* The only child: `asChild` takes exactly one. */}
        <MotionView
          aria-hidden={!open}
          style={collapse.clipStyle}
          onTransitionEnd={collapse.onClipTransitionEnd}
        >
          {/* In the document exactly while the content is. */}
          {links && <LinkedHalf registry={links} half="panel" linkKey={PANEL} ownId={ownId} />}
          <View
            onLayout={collapse.onContentLayout}
            style={[
              collapse.contentStyle,
              styleOverride && typeof styleOverride !== "function"
                ? StyleSheet.flatten(styleOverride)
                : null,
            ]}
          >
            {children}
          </View>
        </MotionView>
      </CollapsiblePrimitive.Content>
    </TextClassContext.Provider>
  );
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger };
export type { CollapsibleContentProps, CollapsibleProps, CollapsibleTriggerProps };
