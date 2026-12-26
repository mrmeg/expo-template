import React, { ErrorInfo } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import { MonoText, SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import type { Theme } from "@mrmeg/expo-ui/constants";

export interface ErrorScreenProps {
  /**
   * The error that was thrown
   */
  error: Error;
  /**
   * Additional error info from React's error boundary
   */
  errorInfo: ErrorInfo | null;
  /**
   * Function to reset the error state and try again
   */
  resetError: () => void;
  /**
   * What happened and what to do, in place of the general wording
   */
  description?: string;
}

/**
 * The way out when "Try again" doesn't help: both exist on every install, so
 * the copy never points at a support channel the app doesn't have.
 */
const LAST_RESORT = Platform.OS === "web" ? "reload the page" : "close and reopen the app";

const DESCRIPTION = `The app hit an error it couldn't recover from. Try again, and if it keeps happening, ${LAST_RESORT}.`;

/**
 * The app's error boundary screen (the root one is
 * `client/features/app/RootErrorBoundary.tsx`): the kit's `EmptyState` with a
 * retry, and in development the error, stack and component stack.
 *
 * Usage:
 * ```tsx
 * <ErrorBoundary catchErrors="always" FallbackComponent={ErrorScreen}>
 *   <App />
 * </ErrorBoundary>
 * ```
 */
export function ErrorScreen({ error, errorInfo, resetError, description = DESCRIPTION }: ErrorScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const [showDetails, setShowDetails] = React.useState(__DEV__);

  // The boundary replaces the whole stack, so there is no header: the screen
  // owns both safe-area edges.
  return (
    <Screen edges={["top", "bottom"]} contentContainerStyle={styles.content} testID="error-screen">
      <View style={styles.column}>
        <EmptyState
          icon="triangle-exclamation-point"
          title="Something went wrong"
          description={description}
          actionLabel="Try again"
          onAction={resetError}
        />

        {/* Development only: what was thrown, and where. */}
        {__DEV__ && (
          <Button
            preset="ghost"
            onPress={() => setShowDetails(!showDetails)}
            style={styles.detailsToggle}
            text={showDetails ? "Hide details" : "Show details"}
          />
        )}

        {showDetails && (
          <View style={styles.errorDetails}>
            <ScrollView style={styles.errorScroll}>
              <SansSerifBoldText size="sm" style={styles.errorLabel}>
                Error
              </SansSerifBoldText>
              <MonoText size="xs" style={styles.errorText}>
                {error.message}
              </MonoText>

              {error.stack && (
                <>
                  <SansSerifBoldText size="sm" style={[styles.errorLabel, styles.stackLabel]}>
                    Stack trace
                  </SansSerifBoldText>
                  <MonoText size="xs" style={styles.errorText}>
                    {error.stack}
                  </MonoText>
                </>
              )}

              {errorInfo?.componentStack && (
                <>
                  <SansSerifBoldText size="sm" style={[styles.errorLabel, styles.stackLabel]}>
                    Component stack
                  </SansSerifBoldText>
                  <MonoText size="xs" style={styles.errorText}>
                    {errorInfo.componentStack}
                  </MonoText>
                </>
              )}
            </ScrollView>
          </View>
        )}
      </View>
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      justifyContent: "center",
      paddingVertical: spacing.xl,
    },
    column: {
      width: "100%",
      maxWidth: 480,
      alignSelf: "center",
      alignItems: "center",
    },
    detailsToggle: {
      marginTop: spacing.md,
      alignSelf: "center",
    },
    // A code block for the trace: sunken, one hairline, no shadow.
    errorDetails: {
      marginTop: spacing.lg,
      width: "100%",
      maxHeight: 300,
      backgroundColor: theme.colors.surfaceSunken,
      borderRadius: spacing.radiusMd,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    errorScroll: {
      flex: 1,
    },
    errorLabel: {
      color: theme.colors.destructive,
      marginBottom: spacing.xs,
    },
    stackLabel: {
      marginTop: spacing.md,
    },
    errorText: {
      color: theme.colors.foreground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
