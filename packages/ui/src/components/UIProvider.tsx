import * as React from "react";
import { Platform } from "react-native";
import { useFeedbackStore, type HapticsSetting } from "../state/feedbackStore";
import { InitialSchemeProvider, useInitialScheme } from "../state/initialScheme";
import { ScreenBackdropContext } from "../state/screenBackdrop";
import { WebDocumentScrollContext } from "../state/webDocumentScroll";
import { getWebDocumentScrollCss } from "../lib/webDocumentScroll";
import type { ResolvedTheme } from "../state/themeStore";
import { PortalHost } from "@rn-primitives/portal";
import { Notification } from "./Notification";
import { StatusBar } from "./StatusBar";
import { PageBehindLayers } from "../lib/modalLayer";
import {
  KeyboardAvoidingView,
  type KeyboardAvoidingViewProps,
} from "./KeyboardAvoidingView";

export interface UIProviderProps {
  children: React.ReactNode;
  /**
   * Mount the package notification renderer for globalUIStore feedback.
   *
   * @default true
   */
  notification?: boolean;
  /**
   * Mount the default @rn-primitives portal host used by package overlays.
   *
   * @default true
   */
  portalHost?: boolean;
  /**
   * Mount the package status bar renderer.
   *
   * @default true
   */
  statusBar?: boolean;
  /**
   * Wrap app content in the package keyboard-avoiding root.
   *
   * @default true on native, false on web
   */
  keyboardAvoiding?: boolean;
  /**
   * Props forwarded to the keyboard-avoiding root when enabled.
   */
  keyboardAvoidingProps?: Omit<KeyboardAvoidingViewProps, "children">;
  /**
   * Which interactions may vibrate on native: `"off"`, `"selection"` (state
   * changes on Switch, Checkbox, Toggle, ToggleGroup, SegmentedControl) or
   * `"all"` (selection plus a light tap on press for Button, pressable Card
   * and Item). Written to the feedback store on mount and whenever it changes;
   * omit it to leave the store as it is. Web never vibrates.
   *
   * @default "selection"
   */
  haptics?: HapticsSetting;
  /**
   * The scheme the first render should use before the persisted preference
   * has been read (a web SSR hint — see `InitialSchemeProvider` in
   * `@mrmeg/expo-ui/state`). Only reaches `useTheme()` calls BELOW this
   * provider; a root layout that reads the theme above it should wrap itself
   * in `InitialSchemeProvider` instead, whose scheme this provider keeps when
   * the prop is left out. Native ignores it.
   */
  initialScheme?: ResolvedTheme;
  /**
   * Web: let the browser scroll the page instead of a `ScrollView` per screen,
   * so mobile browsers collapse their toolbars as the page scrolls. Adds the
   * stylesheet from `getWebDocumentScrollCss()` to the page head; `Screen
   * scroll` then renders a page the document scrolls, and the overlays
   * (`Dialog`, `AlertDialog`, the overlay `Drawer`, `MediaViewer`, notifications) position
   * against the viewport and lock the page while they are open. Read it with
   * `useWebDocumentScroll()`. Server and client must pass the same value.
   * Native ignores it.
   *
   * @default false
   */
  webDocumentScroll?: boolean;
  /**
   * Optional backdrop rendered behind every `Screen` in this subtree (for
   * example an `AmbientGlow` wrapper). Individual screens can override or opt
   * out with `<Screen backdrop={null}>`.
   */
  screenBackdrop?: React.ReactNode;
}

export function UIProvider({
  children,
  notification = true,
  portalHost = true,
  statusBar = true,
  keyboardAvoiding: keyboardAvoidingProp,
  keyboardAvoidingProps,
  haptics,
  initialScheme,
  webDocumentScroll = false,
  screenBackdrop = null,
}: UIProviderProps) {
  const inheritedScheme = useInitialScheme();

  // Controls read the setting at event time (`hapticPress` / `hapticSelection`),
  // so an effect is early enough; no child renders differently because of it.
  React.useEffect(() => {
    if (haptics !== undefined) useFeedbackStore.getState().setHaptics(haptics);
  }, [haptics]);

  // Resolved in the body rather than as a default parameter: the React
  // Compiler can't reorder a computed default, and skipped the component.
  const keyboardAvoiding = keyboardAvoidingProp === undefined ? Platform.OS !== "web" : keyboardAvoidingProp;
  const { style: keyboardAvoidingStyle, ...restKeyboardAvoidingProps } =
    keyboardAvoidingProps ?? {};
  const content = keyboardAvoiding ? (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, keyboardAvoidingStyle]}
      {...restKeyboardAvoidingProps}
    >
      {children}
    </KeyboardAvoidingView>
  ) : (
    children
  );

  const documentScroll = webDocumentScroll && Platform.OS === "web";

  return (
    <WebDocumentScrollContext.Provider value={documentScroll}>
      <ScreenBackdropContext.Provider value={screenBackdrop}>
        {/* An outer hint is kept on web only: native has no server render to match. */}
        <InitialSchemeProvider scheme={initialScheme ?? (Platform.OS === "web" ? inheritedScheme : undefined)}>
          {/* A React 19 style resource: hoisted into <head> on the server and
              deduped by `href` on the client, so the first paint already
              scrolls the document and hydration has nothing to compare. */}
          {documentScroll ? (
            <style href="mrmeg-expo-ui-document-scroll" precedence="mrmeg-expo-ui">
              {getWebDocumentScrollCss()}
            </style>
          ) : null}
          {/* Android: TalkBack must not reach the page behind an open overlay.
              The toast and the overlays below are outside it. */}
          {Platform.OS === "android" ? <PageBehindLayers active={portalHost}>{content}</PageBehindLayers> : content}
          {notification ? <Notification /> : null}
          {portalHost ? <PortalHost /> : null}
          {statusBar ? <StatusBar /> : null}
        </InitialSchemeProvider>
      </ScreenBackdropContext.Provider>
    </WebDocumentScrollContext.Provider>
  );
}
