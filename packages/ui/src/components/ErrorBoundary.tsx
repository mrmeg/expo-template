import React, { Component, ErrorInfo, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, useColorScheme } from "react-native";
import { palette } from "../constants/colors";
import { spacing } from "../constants/spacing";
import { useTheme } from "../hooks/useTheme";
import { translateText } from "../lib/i18n";
import { Button } from "./Button";
import { BodyText, HeadingText, MonoText } from "./StyledText";

/** What a fallback receives: the error, React's component stack, and a reset. */
export interface ErrorFallbackProps {
  error: Error;
  errorInfo: ErrorInfo | null;
  resetError: () => void;
}

interface ErrorBoundaryProps {
  /**
   * When to catch errors
   * - "always": Catch in all environments
   * - "dev": Only catch in development
   * - "prod": Only catch in production
   * - "never": Never catch (errors bubble up)
   */
  catchErrors: "always" | "dev" | "prod" | "never";
  /**
   * Child components to render
   */
  children: ReactNode;
  /**
   * Custom error fallback component. Omitted: the kit's own fallback, a
   * message with a "Try again" button (and the error text in `__DEV__`).
   */
  FallbackComponent?: React.ComponentType<ErrorFallbackProps>;
  /**
   * Optional app-owned error reporter.
   */
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

const FALLBACK_TITLE = "Something went wrong";
const FALLBACK_DESCRIPTION = "Try again. If it keeps happening, close and reopen the app.";
const FALLBACK_RETRY = "Try again";

/**
 * The app's translation of one of the fallback's strings
 * (`configureExpoUiI18n`), or the English. A fallback is drawn after a crash,
 * and the crash may be in the app's translator: one that throws gives the
 * English, so the fallback still draws.
 */
function copy(key: string, english: string): string {
  try {
    return translateText(key, english) ?? english;
  } catch {
    return english;
  }
}

/**
 * The plain fallback: React Native primitives and palette literals only, no
 * theme store, fonts or kit components. Drawn when the kit fallback itself
 * throws (say the crash was in the theme), so a crash never ends blank.
 */
function PlainErrorFallback({ resetError }: { resetError: () => void }) {
  const dark = useColorScheme() === "dark";
  const foreground = dark ? palette.neutral50 : palette.neutral950;
  return (
    <View
      accessibilityRole="alert"
      style={[plainStyles.container, { backgroundColor: dark ? palette.neutral950 : palette.white }]}
    >
      <Text style={[plainStyles.title, { color: foreground }]}>
        {copy("errorBoundary.title", FALLBACK_TITLE)}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={resetError}
        style={[plainStyles.button, { borderColor: foreground }]}
      >
        <Text style={[plainStyles.buttonLabel, { color: foreground }]}>
          {copy("errorBoundary.retry", FALLBACK_RETRY)}
        </Text>
      </Pressable>
    </View>
  );
}

/** Catches a throw from the kit fallback and draws `PlainErrorFallback` instead. */
class FallbackGuard extends Component<{ resetError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <PlainErrorFallback resetError={this.props.resetError} /> : this.props.children;
  }
}

/**
 * The fallback `ErrorBoundary` draws when it is given no `FallbackComponent`:
 * a heading, one line on what to do, and a "Try again" button that calls
 * `resetError`, each the app's translation of its `errorBoundary.*` key
 * (`configureExpoUiI18n`). In `__DEV__` the error's message is shown under it. It fills
 * the boundary's box on the `background` color, centered, so it works for a
 * whole app or one section. Pass your own `FallbackComponent` for anything
 * more (support links, reporting, a safe-area screen).
 */
function DefaultErrorFallback({ error, resetError }: ErrorFallbackProps) {
  const { theme } = useTheme();
  return (
    <View accessibilityRole="alert" style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.content}>
        <HeadingText style={styles.centered}>{copy("errorBoundary.title", FALLBACK_TITLE)}</HeadingText>
        <BodyText style={[styles.centered, { color: theme.colors.mutedForeground }]}>
          {copy("errorBoundary.description", FALLBACK_DESCRIPTION)}
        </BodyText>
        {__DEV__ ? (
          <MonoText selectable size="sm" style={[styles.centered, { color: theme.colors.mutedForeground }]}>
            {error.message || String(error)}
          </MonoText>
        ) : null}
        <Button text={copy("errorBoundary.retry", FALLBACK_RETRY)} onPress={resetError} style={styles.button} />
      </View>
    </View>
  );
}

/**
 * ErrorBoundary catches JavaScript errors anywhere in the child component tree,
 * logs those errors, and displays a fallback UI: `FallbackComponent` when
 * given, `DefaultErrorFallback` otherwise.
 *
 * Usage:
 * ```tsx
 * <ErrorBoundary catchErrors="always" FallbackComponent={ErrorScreen}>
 *   <App />
 * </ErrorBoundary>
 * ```
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    error: null,
    errorInfo: null,
  };

  /**
   * Determine if errors should be caught based on config and environment
   */
  private shouldCatchErrors(): boolean {
    const { catchErrors } = this.props;

    if (catchErrors === "always") return true;
    if (catchErrors === "never") return false;
    if (catchErrors === "dev") return __DEV__;
    if (catchErrors === "prod") return !__DEV__;

    return true;
  }

  /**
   * Reset the error state to try rendering again
   */
  resetError = () => {
    this.setState({ error: null, errorInfo: null });
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Update state with error info
    this.setState({ errorInfo });

    // Log error to console in development
    if (__DEV__) {
      console.error("ErrorBoundary caught an error:", error);
      console.error("Error info:", errorInfo);
    }

    this.props.onError?.(error, errorInfo);
  }

  render() {
    const { children, FallbackComponent } = this.props;
    const { error, errorInfo } = this.state;

    // If no error or we shouldn't catch, render children normally
    if (!error || !this.shouldCatchErrors()) {
      return children;
    }

    // If custom fallback component provided, use it
    if (FallbackComponent) {
      return (
        <FallbackComponent
          error={error}
          errorInfo={errorInfo}
          resetError={this.resetError}
        />
      );
    }

    // Default: the kit fallback, guarded so a throw inside it still leaves a
    // way out.
    return (
      <FallbackGuard resetError={this.resetError}>
        <DefaultErrorFallback error={error} errorInfo={errorInfo} resetError={this.resetError} />
      </FallbackGuard>
    );
  }
}

const styles = /*#__PURE__*/ StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.screenPadding,
    paddingVertical: spacing.xl,
  },
  content: {
    width: "100%",
    maxWidth: 400,
    alignItems: "center",
    gap: spacing.sm,
  },
  centered: {
    textAlign: "center",
  },
  button: {
    marginTop: spacing.md,
  },
});

const plainStyles = /*#__PURE__*/ StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.screenPadding,
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
    textAlign: "center",
  },
  button: {
    minHeight: spacing.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: "600",
  },
});
