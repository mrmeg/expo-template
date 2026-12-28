import * as React from "react";
import { GestureResponderEvent, Modal, Platform, StyleSheet, View, ViewProps, type ViewStyle } from "react-native";
import * as DialogPrimitive from "./overlayPrimitives/dialog";
import * as AlertDialogPrimitive from "./overlayPrimitives/alertDialog";
import { MotionView, type MotionStyle } from "../lib/MotionView";
import { usePresence } from "../hooks/usePresence";
import { useReducedMotion } from "../hooks/useReduceMotion";
import { useFloatingOverlay } from "../lib/floatingOverlayRegistry";
import { durations, easings } from "../constants/motion";
import { KeyboardAvoidingView } from "./KeyboardAvoidingView";
import { useWindowInsets } from "../hooks/useWindowInsets";
import { SUPPORTED_ORIENTATIONS } from "../lib/modalOrientations";
import { useKeyboardDismissResponder } from "./keyboardDismiss";
import { TextClassContext, TextColorContext } from "./StyledText.context";
import { StyledText } from "./StyledText";
import { useTheme } from "../hooks/useTheme";
import { useOverlayEdge } from "../hooks/useOverlayEdge";
import { useShape } from "../hooks/useShape";
import { spacing } from "../constants/spacing";
import { palette } from "../constants/colors";
import { useReportUncontrolled } from "../lib/reportUncontrolled";
import { webFixedFill } from "../lib/webDocumentScroll";
import { WebDocumentScrollOff, useWebDocumentScroll } from "../state/webDocumentScroll";
import { useBottomSheetPortalContainer } from "./bottomSheetPortal";

// ============================================================================
// Presentation
// ============================================================================

interface DialogPresentationProps {
  /** The primitive's portal for this dialog kind; Android and web render through it. */
  Portal: typeof DialogPrimitive.Portal | typeof AlertDialogPrimitive.Portal;
  /**
   * Keep the dialog mounted: `usePresence`'s `mounted`, true from the moment
   * the root opens until the exit transition has ended. The primitive portal
   * is force-mounted, so it does not drop its children the moment the root
   * closes.
   */
  mounted: boolean;
  /** Custom `@rn-primitives/portal` host name; honored on Android and web only. */
  portalHost?: string;
  /** Close request from the platform (hardware back / TV menu); wired to the root's `onOpenChange`. */
  onRequestClose: () => void;
  children: React.ReactNode;
}

/**
 * Presentation for dialog content.
 *
 * iOS presents through React Native's `Modal`, rendered inline where the
 * dialog sits in the tree rather than through the portal host. Until 0.27.1
 * both dialogs rendered into `UIProvider`'s portal host inside
 * react-native-screens' `FullWindowOverlay`, which stacks above native stack
 * modals by adding its container straight to the `UIWindow`. No
 * `UIViewController` sits above that container, and `expo-modules-core`'s
 * `ExpoSwiftUI.HostingView` — which attaches its `UIHostingController` only
 * when `reactViewController()` finds a parent controller — removed the SwiftUI
 * view instead. Every `@expo/ui`-hosted control inside (`TextInput`, `Slider`,
 * `SegmentedControl`) was a zero-height box: no editable element, no focus, no
 * keyboard (seen on iOS 27 with `@mrmeg/expo-ui` 0.27.0; reproduced in the
 * template's `Dialog` `form` variant — the accessibility tree listed only the
 * field labels, and the same content mounted with the overlay removed).
 *
 * `Modal` presents a real view controller, so hosted controls mount and take
 * focus on the first tap. RN presents it from the view controller nearest the
 * `Modal`'s own host view, which is why it renders inline: a `Modal` in the
 * root portal host presents from the root controller and silently fails
 * whenever that controller already presents a native stack modal or a sheet
 * (device-verified: the trigger reported expanded, nothing appeared). Inline,
 * the presenter is whatever screen, native stack modal or sheet contains the
 * dialog, and the dialog stacks above it. The trade-off: content hosted by
 * `FullWindowOverlay` (`Drawer`, `Popover`, `Select`, `DropdownMenu`,
 * `Tooltip`) has no view controller either, so a dialog placed inside that
 * content cannot present on iOS — render it at screen level and open it from
 * the item's `onPress`.
 *
 * Android and web render into the portal host, as before.
 *
 * Both stay up through the exit transition: the iOS `Modal` is dismissed only
 * once `mounted` turns false, so it blocks touches for the exit's length
 * (`usePresence` bounds that at `exitMs + 100` ms when no end event arrives).
 */
function DialogPresentation({
  Portal,
  mounted,
  portalHost,
  onRequestClose,
  children,
}: DialogPresentationProps) {
  const sheetContainer = useBottomSheetPortalContainer();
  const id = React.useId();
  if (!mounted) {
    return null;
  }
  if (Platform.OS !== "ios") {
    return (
      <Portal
        forceMount
        hostName={portalHost}
        {...(Platform.OS === "web" && sheetContainer ? { container: sheetContainer } : null)}
      >
        {/* The portal host lists its overlays without keys. When one dialog leaves
            while another is open, React would hand the first one's instance to the
            second, with its Back handler, which only closes the first. */}
        <React.Fragment key={id}>{children}</React.Fragment>
      </Portal>
    );
  }
  return (
    <Modal
      visible
      transparent
      animationType="none"
      presentationStyle="overFullScreen"
      supportedOrientations={SUPPORTED_ORIENTATIONS}
      onRequestClose={onRequestClose}
    >
      {children}
    </Modal>
  );
}

/**
 * Keyboard avoidance owner for dialog content.
 *
 * Dialog content sits outside `UIProvider`'s root `KeyboardAvoidingView` on
 * both native platforms — the iOS `Modal` above is presented outside it, and
 * on Android the primitive `Portal` renders into `UIProvider`'s `PortalHost`,
 * a sibling of the root avoidance — so nothing else can keep a focused dialog
 * field and the footer above the keyboard. This wrapper pads the centered
 * container by the keyboard height, and the card (capped at 85% of the
 * remaining height) recenters in the space that is left. It is the package
 * `KeyboardAvoidingView` (keyboard-controller on native, which observes the
 * main window's IME on Android, where the portal-hosted dialog lives), so
 * `useKeyboardAvoidance()` is `true` inside `DialogContent` and a
 * `DismissKeyboard` in dialog content adds no second layer. Do not wrap dialog
 * content in another `KeyboardAvoidingView`.
 *
 * Web has no software keyboard and keeps the portal-host tree unchanged.
 */
/**
 * On native the overlay (an iOS `Modal`, the Android portal) covers the whole
 * window, so the centered container pads the safe-area insets: `sizer`'s 85 %
 * is then 85 % of the area between the Dynamic Island and the home indicator,
 * not of the screen. Web's overlay is the viewport; nothing to pad.
 */
function useDialogSafeAreaPadding(): ViewStyle | null {
  const insets = useWindowInsets();
  if (Platform.OS === "web") return null;
  return {
    paddingTop: insets.top,
    paddingBottom: insets.bottom,
    paddingLeft: insets.left,
    paddingRight: insets.right,
  };
}

function DialogKeyboardAvoidance({ children }: { children: React.ReactNode }) {
  if (Platform.OS === "web") {
    return <>{children}</>;
  }
  return (
    <KeyboardAvoidingView
      style={overlayStyles.fill}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

/**
 * Tap-away keyboard dismissal for dialog content.
 *
 * The iOS `Modal` sits outside any app-level `DismissKeyboard`, and the
 * portal-hosted tree on Android does too, so a tap on the card's dead space
 * (padding, labels, the gap between fields and footer) left the keyboard up.
 * The dialogs carry the same boundary as `DismissKeyboard` and
 * `BottomSheet.Content` (`useKeyboardDismissResponder`): `Close` / `Action` /
 * `Cancel`, buttons and fields win the negotiation and fire on the first tap,
 * and the boundary dismisses on release of an otherwise unclaimed single-finger
 * tap within the travel slop, through the registered field's blur handle with a
 * `KeyboardController.dismiss()` fallback. Inert on web (returns `{}`).
 *
 * Where it sits differs per primitive. `@rn-primitives/dialog`'s native
 * `Content` claims every touch that reaches it (`onStartShouldSetResponder`
 * returning `true`), so the overlay `Pressable`'s `closeOnPress` never fires for
 * a tap inside the card — and that claim ends the bubble negotiation before any
 * ancestor is asked, so a boundary on the centered container was never armed
 * for a card tap (Pixel 6a: dead-space taps left the keyboard up). `Dialog`
 * therefore puts the boundary on the `Content` itself and keeps the claim
 * (`claimsTouch`): the boundary arms, then answers `true` as the primitive
 * did. `@rn-primitives/alert-dialog`'s `Content` claims nothing, so
 * `AlertDialog` keeps the never-claiming boundary on its centered container,
 * which also covers its backdrop (the alert overlay does not close on press).
 * A `Dialog` backdrop tap is still the primitive `Overlay`'s: it closes the
 * dialog and the keyboard drops with it.
 */
function useDialogKeyboardDismissBoundary(claimsTouch = false) {
  const boundary = useKeyboardDismissResponder();
  return React.useMemo(() => {
    if (!claimsTouch || Platform.OS === "web") return boundary;
    return {
      ...boundary,
      onStartShouldSetResponder: (event: GestureResponderEvent) => {
        boundary.onStartShouldSetResponder?.(event);
        return true;
      },
    };
  }, [boundary, claimsTouch]);
}

/**
 * Presence and transitions shared by `DialogContent` and `AlertDialogContent`,
 * the same on iOS, Android and web: the backdrop fades and the card scales from
 * 0.96, entering over `normal` with the enter easing and leaving over `fast`
 * with the exit easing. The backdrop's opacity transition is the one whose end
 * unmounts the dialog. `transitionProperty` stays declared for the views' whole
 * life (Reanimated ignores a transition first declared with the value change);
 * under reduce motion the duration is dropped, so every change is immediate.
 */
function useDialogMotion(open: boolean, overlayColor: string) {
  const reduceMotion = useReducedMotion();
  const { mounted, shown, onTransitionEnd } = usePresence(open, reduceMotion ? 0 : durations.fast);
  const transition: MotionStyle = reduceMotion
    ? {}
    : {
      transitionDuration: shown ? `${durations.normal}ms` : `${durations.fast}ms`,
      transitionTimingFunction: shown ? easings.enter : easings.exit,
    };
  const backdropStyle: MotionStyle = {
    backgroundColor: overlayColor,
    opacity: shown ? 1 : 0,
    transitionProperty: "opacity",
    ...transition,
  };
  const cardStyle: MotionStyle = {
    transform: [{ scale: shown ? 1 : 0.96 }],
    transitionProperty: "transform",
    ...transition,
  };
  return { mounted, onTransitionEnd, backdropStyle, cardStyle };
}

// ============================================================================
// Dialog
// ============================================================================

// These re-exports and the compound components below carry explicit type
// annotations because React Native 0.88 resolves primitive ref types through
// its private `ReactNativeElement`, which declaration emit cannot name
// portably (TS2883). Annotating with `typeof <primitive>` keeps the emitted
// .d.ts pointing at the primitive's own public types instead.
const DialogTrigger: typeof DialogPrimitive.Trigger = DialogPrimitive.Trigger;
const DialogClose: typeof DialogPrimitive.Close = DialogPrimitive.Close;

/**
 * Whether a dialog is open, held here and not by the primitive, so that
 * `closeFloatingOverlays({ dialogs: true })` can close one in any state: also a
 * dialog that still waits for its code on web, which has no content yet. It is
 * registered from the commit after it opened, so a dialog that opens together with
 * the change of screen that calls it stays.
 */
function useDialogOpen({ open: controlled, defaultOpen = false, onOpenChange }: DialogPrimitive.RootProps) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultOpen);
  const open = controlled ?? uncontrolled;
  const change = (next: boolean) => {
    if (controlled === undefined) setUncontrolled(next);
    else if (next !== open) onOpenChange?.(next);
  };
  // As the primitive does: an action that also closes the overlays is one change.
  useReportUncontrolled(uncontrolled, controlled !== undefined, onOpenChange);
  useFloatingOverlay(open, () => change(false), "dialog");
  return { open, onOpenChange: change };
}

interface DialogProps extends DialogPrimitive.RootProps {
  children: React.ReactNode;
}

function DialogRoot({ children, open, defaultOpen, onOpenChange, ...props }: DialogProps) {
  const state = useDialogOpen({ open, defaultOpen, onOpenChange });
  return (
    <DialogPrimitive.Root {...props} {...state}>
      {children}
    </DialogPrimitive.Root>
  );
}

interface DialogContentProps extends DialogPrimitive.ContentProps {
  portalHost?: string;
}

function DialogContent({
  portalHost,
  style,
  children,
  ...props
}: DialogContentProps) {
  const { theme, getContrastingColor } = useTheme();
  const overlayEdge = useOverlayEdge();
  const dialogRadius = useShape("dialog")?.borderRadius ?? spacing.radiusLg;
  const safeAreaPadding = useDialogSafeAreaPadding();
  const { open, onOpenChange } = DialogPrimitive.useRootContext();
  const dismissBoundaryProps = useDialogKeyboardDismissBoundary(true);
  const textColor = getContrastingColor(
    theme.colors.popover,
    palette.white,
    palette.black,
  );
  // Under web document scrolling the page outgrows the window, and the
  // portal sits in <body>: pin the layer to the viewport instead.
  const layerFill = useWebDocumentScroll() ? webFixedFill : StyleSheet.absoluteFill;
  const { mounted, onTransitionEnd, backdropStyle, cardStyle } = useDialogMotion(
    open,
    theme.colors.overlay,
  );

  return (
    <DialogPresentation
      Portal={DialogPrimitive.Portal}
      mounted={mounted}
      portalHost={portalHost}
      onRequestClose={() => onOpenChange(false)}
    >
      <DialogPrimitive.Overlay
        forceMount
        // On web the primitive wraps the overlay in a react-native-web
        // Pressable whose click handler stops propagation unconditionally.
        // With that Pressable between the overlay and the Radix content,
        // outside presses (mouse and touch) and Escape never dismissed the
        // dialog, so a dialog without a Close button was stuck. `asChild`
        // makes the primitive clone our fade wrapper instead, removing the
        // Pressable; Radix dismissal then works. Native keeps the Pressable,
        // which is what implements closeOnPress there.
        asChild={Platform.OS === "web"}
        // The native overlay's own `closeOnPress` toggles (`onOpenChange(!open)`),
        // and it stays mounted while the dialog fades out: a second quick tap
        // reopened the dialog when it landed before the `pointerEvents` style
        // below reached the UI thread. A press here can only ever close.
        {...(Platform.OS === "web"
          ? null
          : { closeOnPress: false, onPress: () => onOpenChange(false) })}
        style={StyleSheet.flatten([
          layerFill,
          Platform.OS === "web" && { zIndex: 50 },
          !open && { pointerEvents: "none" as const },
        ])}
      >
        <MotionView style={[layerFill, backdropStyle]} onTransitionEnd={onTransitionEnd}>
          <DialogKeyboardAvoidance>
            <View style={[overlayStyles.centeredContainer, safeAreaPadding]} testID="dialog-safe-area">
              <MotionView style={[overlayStyles.sizer, cardStyle]}>
                <TextColorContext.Provider value={textColor}>
                  <TextClassContext.Provider value="">
                    {/* Outside the primitive Content, whose `asChild` slots its direct child. */}
                    <WebDocumentScrollOff>
                      <DialogPrimitive.Content
                        forceMount
                        style={StyleSheet.flatten([
                          {
                            backgroundColor: theme.colors.popover,
                            borderWidth: 1,
                            borderRadius: dialogRadius,
                            padding: spacing.dialogPadding,
                            gap: spacing.md,
                            width: "100%",
                            // Shadow in light, border in dark and more contrast.
                            ...overlayEdge("soft"),
                          },
                          style,
                        ])}
                        {...dismissBoundaryProps}
                        {...props}
                      >
                        {children}
                      </DialogPrimitive.Content>
                    </WebDocumentScrollOff>
                  </TextClassContext.Provider>
                </TextColorContext.Provider>
              </MotionView>
            </View>
          </DialogKeyboardAvoidance>
        </MotionView>
      </DialogPrimitive.Overlay>
    </DialogPresentation>
  );
}

function DialogHeader({ children, style, ...props }: ViewProps) {
  return (
    <View style={StyleSheet.flatten([{ gap: spacing.xs }, style])} {...props}>
      {children}
    </View>
  );
}

function DialogFooter({ children, style, ...props }: ViewProps) {
  return (
    <View
      style={StyleSheet.flatten([
        {
          flexDirection: "row" as const,
          justifyContent: "flex-end" as const,
          gap: spacing.sm,
        },
        style,
      ])}
      {...props}
    >
      {children}
    </View>
  );
}

function DialogTitle({
  children,
  style,
  ...props
}: DialogPrimitive.TitleProps & { children: React.ReactNode }) {
  const { theme } = useTheme();

  return (
    <DialogPrimitive.Title asChild>
      <StyledText
        fontWeight="semibold"
        style={StyleSheet.flatten([
          {
            fontSize: 18,
            lineHeight: 24,
            letterSpacing: 0,
            color: theme.colors.text,
          },
          style,
        ])}
        {...props}
      >
        {children}
      </StyledText>
    </DialogPrimitive.Title>
  );
}

function DialogDescription({
  children,
  style,
  ...props
}: DialogPrimitive.DescriptionProps & { children: React.ReactNode }) {
  const { theme } = useTheme();

  return (
    <DialogPrimitive.Description asChild>
      <StyledText
        style={StyleSheet.flatten([
          {
            fontSize: 14,
            lineHeight: 20,
            color: theme.colors.textDim,
          },
          style,
        ])}
        {...props}
      >
        {children}
      </StyledText>
    </DialogPrimitive.Description>
  );
}

type DialogComponent = typeof DialogRoot & {
  Trigger: typeof DialogTrigger;
  Content: typeof DialogContent;
  Header: typeof DialogHeader;
  Footer: typeof DialogFooter;
  Title: typeof DialogTitle;
  Description: typeof DialogDescription;
  Close: typeof DialogClose;
};

const Dialog: DialogComponent = Object.assign(DialogRoot, {
  Trigger: DialogTrigger,
  Content: DialogContent,
  Header: DialogHeader,
  Footer: DialogFooter,
  Title: DialogTitle,
  Description: DialogDescription,
  Close: DialogClose,
});

// ============================================================================
// AlertDialog
// ============================================================================

const AlertDialogTrigger: typeof AlertDialogPrimitive.Trigger = AlertDialogPrimitive.Trigger;
const AlertDialogAction: typeof AlertDialogPrimitive.Action = AlertDialogPrimitive.Action;
const AlertDialogCancel: typeof AlertDialogPrimitive.Cancel = AlertDialogPrimitive.Cancel;

interface AlertDialogProps extends AlertDialogPrimitive.RootProps {
  children: React.ReactNode;
}

function AlertDialogRoot({ children, open, defaultOpen, onOpenChange, ...props }: AlertDialogProps) {
  const state = useDialogOpen({ open, defaultOpen, onOpenChange });
  return (
    <AlertDialogPrimitive.Root {...props} {...state}>
      {children}
    </AlertDialogPrimitive.Root>
  );
}

interface AlertDialogContentProps extends AlertDialogPrimitive.ContentProps {
  portalHost?: string;
}

function AlertDialogContent({
  portalHost,
  style,
  children,
  ...props
}: AlertDialogContentProps) {
  const { theme, getContrastingColor } = useTheme();
  const overlayEdge = useOverlayEdge();
  const dialogRadius = useShape("dialog")?.borderRadius ?? spacing.radiusLg;
  const safeAreaPadding = useDialogSafeAreaPadding();
  const { open, onOpenChange } = AlertDialogPrimitive.useRootContext();
  const dismissBoundaryProps = useDialogKeyboardDismissBoundary();
  const textColor = getContrastingColor(
    theme.colors.popover,
    palette.white,
    palette.black,
  );
  // Under web document scrolling the page outgrows the window, and the
  // portal sits in <body>: pin the layer to the viewport instead.
  const layerFill = useWebDocumentScroll() ? webFixedFill : StyleSheet.absoluteFill;
  const { mounted, onTransitionEnd, backdropStyle, cardStyle } = useDialogMotion(
    open,
    theme.colors.overlay,
  );

  return (
    <DialogPresentation
      Portal={AlertDialogPrimitive.Portal}
      mounted={mounted}
      portalHost={portalHost}
      onRequestClose={() => onOpenChange(false)}
    >
      <AlertDialogPrimitive.Overlay
        forceMount
        // The alert overlay takes no presses, but on Android it covers the
        // window from the portal host: while closing it must let the screen
        // underneath take touches.
        style={StyleSheet.flatten([
          layerFill,
          Platform.OS === "web" && { zIndex: 52 },
          !open && { pointerEvents: "none" as const },
        ])}
      >
        <MotionView style={[layerFill, backdropStyle]} onTransitionEnd={onTransitionEnd}>
          <DialogKeyboardAvoidance>
            <View style={[overlayStyles.centeredContainer, safeAreaPadding]} {...dismissBoundaryProps}>
              <MotionView style={[overlayStyles.sizer, cardStyle]}>
                <TextColorContext.Provider value={textColor}>
                  <TextClassContext.Provider value="">
                    {/* Outside the primitive Content, whose `asChild` slots its direct child. */}
                    <WebDocumentScrollOff>
                      <AlertDialogPrimitive.Content
                        forceMount
                        style={StyleSheet.flatten([
                          {
                            backgroundColor: theme.colors.popover,
                            borderWidth: 1,
                            borderRadius: dialogRadius,
                            padding: spacing.dialogPadding,
                            gap: spacing.md,
                            width: "100%",
                            // Shadow in light, border in dark and more contrast.
                            ...overlayEdge("soft"),
                          },
                          style,
                        ])}
                        {...props}
                      >
                        {children}
                      </AlertDialogPrimitive.Content>
                    </WebDocumentScrollOff>
                  </TextClassContext.Provider>
                </TextColorContext.Provider>
              </MotionView>
            </View>
          </DialogKeyboardAvoidance>
        </MotionView>
      </AlertDialogPrimitive.Overlay>
    </DialogPresentation>
  );
}

function AlertDialogTitle({
  children,
  style,
  ...props
}: AlertDialogPrimitive.TitleProps & { children: React.ReactNode }) {
  const { theme } = useTheme();

  return (
    <AlertDialogPrimitive.Title asChild>
      <StyledText
        fontWeight="semibold"
        style={StyleSheet.flatten([
          {
            fontSize: 18,
            lineHeight: 24,
            letterSpacing: 0,
            color: theme.colors.text,
          },
          style,
        ])}
        {...props}
      >
        {children}
      </StyledText>
    </AlertDialogPrimitive.Title>
  );
}

function AlertDialogDescription({
  children,
  style,
  ...props
}: AlertDialogPrimitive.DescriptionProps & { children: React.ReactNode }) {
  const { theme } = useTheme();

  return (
    <AlertDialogPrimitive.Description asChild>
      <StyledText
        style={StyleSheet.flatten([
          {
            fontSize: 14,
            lineHeight: 20,
            color: theme.colors.textDim,
          },
          style,
        ])}
        {...props}
      >
        {children}
      </StyledText>
    </AlertDialogPrimitive.Description>
  );
}

type AlertDialogComponent = typeof AlertDialogRoot & {
  Trigger: typeof AlertDialogTrigger;
  Content: typeof AlertDialogContent;
  Header: typeof DialogHeader;
  Footer: typeof DialogFooter;
  Title: typeof AlertDialogTitle;
  Description: typeof AlertDialogDescription;
  Action: typeof AlertDialogAction;
  Cancel: typeof AlertDialogCancel;
};

const AlertDialog: AlertDialogComponent = Object.assign(AlertDialogRoot, {
  Trigger: AlertDialogTrigger,
  Content: AlertDialogContent,
  Header: DialogHeader,
  Footer: DialogFooter,
  Title: AlertDialogTitle,
  Description: AlertDialogDescription,
  Action: AlertDialogAction,
  Cancel: AlertDialogCancel,
});

// ============================================================================
// Shared styles
// ============================================================================

const overlayStyles = /*#__PURE__*/ StyleSheet.create({
  // The keyboard-avoiding wrapper fills the overlay so its bottom padding
  // shrinks the centered container instead of the card.
  fill: {
    flex: 1,
  },
  centeredContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  // Sizes the dialog relative to the full-screen centered container. Both the
  // width AND maxHeight must live on this wrapper (the direct flex child of the
  // full-screen container) rather than on Content: a percentage resolves
  // against the parent's resolved box, and this wrapper's box is the screen.
  // Putting `maxHeight: "85%"` on Content instead resolves it against this
  // (content-sized) wrapper — clamping the card to 85% of its own content
  // height, so the footer spills out the bottom.
  sizer: {
    width: "90%",
    maxWidth: 450,
    maxHeight: "85%",
  },
});

// ============================================================================
// Exports
// ============================================================================

export {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
  DialogClose,
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
};

export type {
  DialogProps,
  DialogContentProps,
  AlertDialogProps,
  AlertDialogContentProps,
};
