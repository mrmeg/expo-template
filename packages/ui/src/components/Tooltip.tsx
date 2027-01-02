import * as React from "react";
import { Platform, Pressable, StyleSheet, View, ViewProps } from "react-native";
import { Slot } from "@rn-primitives/slot";
import { TextClassContext, TextColorContext, TextSelectabilityContext } from "./StyledText.context";
import { useTheme } from "../hooks/useTheme";
import { useOverlayEdge } from "../hooks/useOverlayEdge";
import { useOverlayInsets } from "../hooks/useOverlayInsets";
import { spacing } from "../constants/spacing";
import { durations, easings } from "../constants/motion";
import { usePresence } from "../hooks/usePresence";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { composeRefs } from "../lib/composeRefs";
import { useFloatingOverlay } from "../lib/floatingOverlayRegistry";
import { MotionView, type MotionStyle } from "../lib/MotionView";
import { useBottomSheetPortalContainer } from "./bottomSheetPortal";
import { ButtonStackContext } from "../lib/buttonStack";
import * as TooltipPrimitive from "./overlayPrimitives/tooltip";
import { FullWindowOverlay as RNFullWindowOverlay } from "react-native-screens";
import { palette } from "../constants/colors";

// The overlay layer covers the screen but must not swallow touches around the
// content; a style, not the deprecated `pointerEvents` prop (web warns and
// lazily loads its warning module mid-render). While the tooltip animates out,
// nothing in it takes touches (`inert`), so the screen underneath does.
const styles = /*#__PURE__*/ StyleSheet.create({
  passThrough: { pointerEvents: "box-none" },
  inert: { pointerEvents: "none" },
  // Keeps the fading layer above a sheet panel (`z-index: 1`) inside a `<dialog>`.
  webLayer: { zIndex: 50 },
});

/**
 * Whether the tooltip is open, mirrored by `Tooltip` from the primitive's
 * `onOpenChange`. `@rn-primitives/tooltip` exports no root context hook and its
 * `Root` takes no `open` prop, so this is how `TooltipContent` knows when to
 * animate out.
 */
const TooltipOpenContext = React.createContext(false);

type TooltipTriggerProps = TooltipPrimitive.TriggerProps &
  React.RefAttributes<TooltipPrimitive.TriggerRef>;

/**
 * Tooltip Trigger Component
 * The element that triggers the tooltip to appear on hover (web) or press (native)
 */
function TooltipTrigger({ asChild, children, ref, ...props }: TooltipTriggerProps): React.JSX.Element {
  const open = React.useContext(TooltipOpenContext);
  const closeRef = React.useRef<(() => void) | null>(null);
  useFloatingOverlay(open, () => closeRef.current?.());
  return (
    <TooltipPrimitive.Trigger {...props} asChild ref={ref}>
      <TriggerHost asChild={asChild} closeRef={closeRef}>{children}</TriggerHost>
    </TooltipPrimitive.Trigger>
  );
}

/**
 * The element the primitive puts its `close()` on, which is the only way it
 * gives to close a tooltip. Read as the ref attaches: a `Popover` or menu
 * trigger on the same button then puts its own `close()` in the same place.
 */
function TriggerHost({
  asChild,
  closeRef,
  ref,
  ...props
}: React.ComponentProps<typeof Pressable> & {
  asChild?: boolean;
  closeRef: React.RefObject<(() => void) | null>;
}): React.JSX.Element {
  const composedRef = React.useMemo(
    () =>
      composeRefs(ref, (node: unknown) => {
        closeRef.current = (node as TooltipPrimitive.TriggerRef | null)?.close ?? null;
      }),
    [ref, closeRef],
  );
  const Component = asChild ? Slot : Pressable;
  return <Component {...props} ref={composedRef} />;
}

/**
 * FullWindowOverlay wrapper - uses native overlay on iOS for proper z-index handling
 * On Android/Web, uses Fragment to avoid unnecessary nesting
 */
const FullWindowOverlay = Platform.OS === "ios" ? RNFullWindowOverlay : React.Fragment;

/**
 * Tooltip variant styles
 */
export type TooltipVariant = "default" | "dark" | "light";

interface TooltipContentProps extends TooltipPrimitive.ContentProps {
  /**
   * Optional portal host name for custom portal mounting
   */
  portalHost?: string;
  /**
   * Visual variant
   * @default "default"
   */
  variant?: TooltipVariant;
}

/**
 * Tooltip Content Component
 * The content that appears in the tooltip overlay
 * Supports smart positioning, animations, and theme integration
 *
 * Features:
 * - Side positioning (top, bottom, left, right - left/right web only)
 * - Alignment options (start, center, end)
 * - Visual variants (default, dark, light)
 * - Smooth animations
 * - Portal-based rendering for proper z-index
 */
function TooltipContent({
  side = "top",
  align = "center",
  sideOffset = 4,
  portalHost,
  variant = "default",
  ...props
}: TooltipContentProps) {
  const { theme, getContrastingColor } = useTheme();
  const overlayEdge = useOverlayEdge();
  const insets = useOverlayInsets();
  const open = React.useContext(TooltipOpenContext);
  const reduceMotion = useReducedMotion();
  const { mounted, shown, onTransitionEnd } = usePresence(open, reduceMotion ? 0 : durations.instant);
  const sheetContainer = useBottomSheetPortalContainer();
  const isWeb = Platform.OS === "web";

  if (!mounted) {
    return null;
  }

  // Determine colors based on variant
  const getVariantColors = () => {
    switch (variant) {
    case "dark":
      return {
        background: palette.gray800,
        border: palette.gray800,
        text: palette.white,
      };
    case "light":
      return {
        background: palette.white,
        border: palette.gray200,
        text: palette.gray800,
      };
    case "default":
    default:
      return {
        background: theme.colors.popover,
        border: theme.colors.border,
        text: getContrastingColor(theme.colors.popover, palette.white, palette.black),
      };
    }
  };

  const colors = getVariantColors();

  const contentStyle = StyleSheet.flatten([
    {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderRadius: spacing.radiusMd,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      maxWidth: 250,
      // Shadow in light, the variant's border in dark and more contrast.
      ...overlayEdge("soft", colors.border),
      // Radix Popper copies `zIndex` onto its wrapper; keeps the tooltip above a sheet panel (`z-index: 1`).
      ...(isWeb && { zIndex: 50 }),
    },
  ]) ?? undefined;

  // Opacity only: in over `fast` with the enter easing, out over `instant`
  // with the exit easing. `transitionProperty` is declared for the layer's
  // whole life (Reanimated ignores one first declared with the value change),
  // and reduce motion drops the duration.
  const layerMotion: MotionStyle = {
    opacity: shown ? 1 : 0,
    transitionProperty: "opacity",
    ...(reduceMotion
      ? null
      : {
        transitionDuration: shown ? `${durations.fast}ms` : `${durations.instant}ms`,
        transitionTimingFunction: shown ? easings.enter : easings.exit,
      }),
  };

  return (
    <TooltipPrimitive.Portal
      forceMount
      hostName={portalHost}
      {...(isWeb && sheetContainer ? { container: sheetContainer } : null)}
    >
      <FullWindowOverlay>
        <TooltipPrimitive.Overlay
          forceMount
          // While closing it takes no touches, so the screen underneath (behind
          // `FullWindowOverlay` on iOS) takes them instead. Its own tap-away
          // close still clears the primitive's trigger position, which the
          // native Portal needs, so that close is immediate on native; the
          // primitive exposes nothing to close through without it.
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
            <TextColorContext.Provider value={colors.text}>
              <TextClassContext.Provider value="">
                <TextSelectabilityContext.Provider value={false}>
                  <ButtonStackContext value={false}>
                    <TooltipPrimitive.Content
                      forceMount
                      side={side}
                      align={align}
                      sideOffset={sideOffset}
                      insets={insets}
                      style={contentStyle}
                      {...props}
                    />
                  </ButtonStackContext>
                </TextSelectabilityContext.Provider>
              </TextClassContext.Provider>
            </TextColorContext.Provider>
          </MotionView>
        </TooltipPrimitive.Overlay>
      </FullWindowOverlay>
    </TooltipPrimitive.Portal>
  );
}

/**
 * Tooltip Body Component
 * Simple wrapper for tooltip content with padding
 */
interface TooltipBodyProps extends ViewProps {
  children: React.ReactNode;
}

function TooltipBody({ children, style, ...props }: TooltipBodyProps) {
  return (
    <View
      style={[
        {
          paddingHorizontal: spacing.xxs,
          paddingVertical: spacing.xxs,
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

interface TooltipProps extends TooltipPrimitive.RootProps {
  /**
   * Time to wait before showing tooltip (web only)
   * @default 700
   */
  delayDuration?: number;
  /**
   * Time between tooltips when moving cursor (web only)
   * @default 300
   */
  skipDelayDuration?: number;
}

/**
 * Tooltip Root Component
 * Manages tooltip state and provides context for trigger and content
 *
 * Usage:
 * ```tsx
 * // Basic tooltip: a short hint on a control that already has a label
 * <Tooltip>
 *   <TooltipTrigger asChild>
 *     <Button preset="outline" onPress={copyLink} text="Copy link" />
 *   </TooltipTrigger>
 *   <TooltipContent>
 *     <StyledText size="sm">Anyone with the link can view</StyledText>
 *   </TooltipContent>
 * </Tooltip>
 *
 * // With positioning, on a focusable icon control (a bare Icon gets no focus)
 * <Tooltip>
 *   <TooltipTrigger asChild>
 *     <IconButton icon="info" accessibilityLabel="About sync" onPress={openSyncHelp} />
 *   </TooltipTrigger>
 *   <TooltipContent side="bottom" align="start">
 *     <StyledText size="sm">Syncs every 15 minutes on Wi-Fi</StyledText>
 *   </TooltipContent>
 * </Tooltip>
 *
 * // Dark variant
 * <Tooltip>
 *   <TooltipTrigger asChild>
 *     <Button preset="ghost" onPress={openHelp} text="Help" />
 *   </TooltipTrigger>
 *   <TooltipContent variant="dark">
 *     <StyledText size="sm">Opens the help center</StyledText>
 *   </TooltipContent>
 * </Tooltip>
 * ```
 */
function Tooltip({
  delayDuration = 700,
  skipDelayDuration = 300,
  onOpenChange,
  ...props
}: TooltipProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <TooltipOpenContext.Provider value={open}>
      <TooltipPrimitive.Root
        delayDuration={delayDuration}
        skipDelayDuration={skipDelayDuration}
        {...props}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange?.(next);
        }}
      />
    </TooltipOpenContext.Provider>
  );
}

type TooltipCompound = typeof Tooltip & {
  Trigger: typeof TooltipTrigger;
  Content: typeof TooltipContent;
  Body: typeof TooltipBody;
};

/**
 * Tooltip Component with Sub-components
 * Properly typed interface for dot notation access (e.g., Tooltip.Trigger).
 * The annotation is what keeps declaration emit portable — see Dialog.tsx (TS2883).
 */
const TooltipComponent: TooltipCompound = Object.assign(Tooltip, {
  Trigger: TooltipTrigger,
  Content: TooltipContent,
  Body: TooltipBody,
});

export {
  TooltipComponent as Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipBody,
};

export type {
  TooltipContentProps,
  TooltipBodyProps,
  TooltipProps,
};
