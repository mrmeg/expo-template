import React, { createContext, useContext, useEffect, useRef, type ComponentRef } from "react";
import { AccessibilityInfo, View, Platform } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { DismissKeyboard } from "@mrmeg/expo-ui/components/DismissKeyboard";
import { dismissKeyboard } from "@mrmeg/expo-ui/components/keyboardDismiss";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { SansSerifText, StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { headingProps } from "@/client/lib/headingProps";
import { authFormStyles } from "./authFormStyles";

/**
 * The form title's heading level on web. 1 where the form is the page's title
 * (a signed-out tab), 2 under a page that shows its own. `AuthScreen` sets it.
 */
export const AuthTitleLevelContext = createContext<1 | 2>(1);

/**
 * Whether the person came to this step from another one. The control they used is
 * gone then, so on web the new step takes the focus and shows from its title, on
 * native its title is announced, and a code field is ready to type in. Not on arrival: a page never takes the focus.
 * `AuthScreen` sets it.
 */
export const AuthStepMovedContext = createContext(false);

/** The top of a new step on web: in view, and read out unless one of its fields has the focus. */
function useStepStart(title: React.ReactNode) {
  const moved = useContext(AuthStepMovedContext);
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!moved) return;
    if (Platform.OS !== "web") {
      // The control VoiceOver or TalkBack stood on is gone, and nothing else says so.
      if (typeof title === "string") AccessibilityInfo.announceForAccessibility(title);
      return;
    }
    const top = ref.current as unknown as HTMLElement | null;
    if (!(document.activeElement instanceof HTMLInputElement)) top?.focus?.({ preventScroll: true });
    top?.scrollIntoView?.({ block: "nearest" });
    // Once a step: its title changing under the person is not a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moved]);
  return moved && Platform.OS === "web" ? { ref, tabIndex: -1 as const } : { ref };
}

/**
 * The shell every auth form renders, laid flat on the screen gutter (no card,
 * border or tint) and from one left edge: optional logo, a title and description,
 * an error above the fields, the fields themselves, and an optional footer row.
 * The name is kept for the forms and callers that import it.
 *
 * Also owns the "embedded vs standalone" wrapper. Standalone (a form owning the
 * screen) gets a `DismissKeyboard` boundary + centering `ScrollView`; `embedded`
 * (rendered inside a parent scroll view, which is how `AuthScreen`, the
 * `auth-demo` route and the showcase gallery use the forms) gets a plain
 * full-width `View` so there is no nested scroll container.
 *
 * The API is the intersection of what the five forms' shells needed, so success
 * screens (forgot/reset password) reuse it too: they pass their own title and no
 * error/footer.
 *
 * This module is part of the lazy auth-components chunk: only the components in
 * this folder may import it, and only statically. See ./index.ts.
 */
export interface AuthFormCardProps {
  /** Form heading. Forms resolve their own i18n fallback before passing it. */
  title: React.ReactNode;
  /** Sub-heading under the title. Omitted entirely when nullish. */
  description?: React.ReactNode;
  /** Error line rendered above `children`, with an icon. Blank/undefined hides it. */
  error?: string;
  /** Logo element above the title. */
  logo?: React.ReactNode;
  /** Set to true when the form is embedded in a parent scroll view. */
  embedded?: boolean;
  /** Footer row (links back to other views). Omitted entirely when nullish. */
  footer?: React.ReactNode;
  /** The form's fields and submit button. */
  children: React.ReactNode;
}

export function AuthFormCard({
  title,
  description,
  error,
  logo,
  embedded = false,
  footer,
  children,
}: AuthFormCardProps) {
  const { theme } = useTheme();
  const { headerInset } = useScreenChrome();
  const handleScroll = useScreenScrollHandler();
  const styles = authFormStyles(theme);
  const titleLevel = useContext(AuthTitleLevelContext);
  const stepStart = useStepStart(title);

  const form = (
    <View style={styles.formWrapper}>
      {logo && <View style={styles.logoContainer}>{logo}</View>}
      <View {...stepStart} style={[styles.header, webStepStart]}>
        <StyledText semantic="title" {...headingProps(titleLevel)} style={styles.title}>
          {title}
        </StyledText>
        {!!description && (
          <SansSerifText size="body" style={styles.description}>{description}</SansSerifText>
        )}
      </View>

      <View style={styles.content}>
        {!!error && (
          <View style={styles.error} accessible accessibilityRole="alert">
            <Icon name="circle-exclamation-point" size={20} color="destructive" decorative />
            <SansSerifText size="base" fontWeight="medium" style={styles.errorText}>
              {error}
            </SansSerifText>
          </View>
        )}

        {children}
      </View>

      {!!footer && <View style={styles.footer}>{footer}</View>}
    </View>
  );

  if (embedded) {
    return <View style={styles.embeddedContainer}>{form}</View>;
  }

  return (
    <DismissKeyboard style={styles.keyboardAvoid} scrollable={false}>
      <NativeHeaderScrollView
        contentContainerStyle={[
          styles.scrollContent,
          headerInset > 0 ? { paddingTop: spacing.xl + headerInset } : null,
        ]}
        // Leave tap dismissal to the boundary, including non-scrolling drags.
        keyboardShouldPersistTaps="always"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={Platform.OS === "android" ? dismissKeyboard : undefined}
        showsVerticalScrollIndicator={false}
      >
        {form}
      </NativeHeaderScrollView>
    </DismissKeyboard>
  );
}

/** Clear of the sticky top bar when scrolled to, and without a ring: it takes the focus only to be read out. */
const webStepStart = Platform.OS === "web" ? ({ scrollMarginTop: 96, outlineWidth: 0 } as object) : null;
