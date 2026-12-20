/**
 * NitroUI overlay for `client/components/ErrorScreen.tsx`.
 *
 * In the original component, `errorDetails` has `maxHeight: 300` with `height: auto`,
 * while the inner `ScrollView` sets `flex: 1` (`flexBasis: 0` in Yoga). Inside an
 * auto-height parent bounded by `maxHeight`, `flexBasis: 0` measures the ScrollView as
 * 0 pt tall, leaving `errorDetails` an empty 34 pt box. Using `flexGrow: 1, flexShrink: 1`
 * (keeping `flexBasis: auto`) lets Yoga measure the error details content up to 300 pt
 * and scroll smoothly when the stack trace overflows.
 */
import React from 'react'
import { Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useTheme } from '@mrmeg/expo-ui/hooks'
import { createThemedStyles } from '@mrmeg/expo-ui/lib'
import { spacing, type Theme } from '@mrmeg/expo-ui/constants'
import { MonoText, SansSerifBoldText } from '@mrmeg/expo-ui/components/StyledText'
import { Button } from '@mrmeg/expo-ui/components/Button'
import { EmptyState } from '@mrmeg/expo-ui/components/EmptyState'
import { Screen } from '@mrmeg/expo-ui/components/Screen'
import type { ErrorScreenProps } from 'original:client/components/ErrorScreen.tsx'

export type { ErrorScreenProps }

const LAST_RESORT = Platform.OS === 'web' ? 'reload the page' : 'close and reopen the app'

export function ErrorScreen({ error, errorInfo, resetError }: ErrorScreenProps) {
  const { theme } = useTheme()
  const styles = themedStyles(theme)
  const [showDetails, setShowDetails] = React.useState(__DEV__)

  return (
    <Screen edges={['top', 'bottom']} contentContainerStyle={styles.content} testID="error-screen">
      <View style={styles.column}>
        <EmptyState
          icon="triangle-exclamation-point"
          title="Something went wrong"
          description={`The app hit an error it couldn't recover from. Try again, and if it keeps happening, ${LAST_RESORT}.`}
          actionLabel="Try again"
          onAction={resetError}
        />

        {__DEV__ && (
          <Button
            preset="ghost"
            onPress={() => setShowDetails(!showDetails)}
            style={styles.detailsToggle}
            text={showDetails ? 'Hide details' : 'Show details'}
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
  )
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      justifyContent: 'center',
      paddingVertical: spacing.xl,
    },
    column: {
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
      alignItems: 'center',
    },
    detailsToggle: {
      marginTop: spacing.md,
      alignSelf: 'center',
    },
    errorDetails: {
      marginTop: spacing.lg,
      width: '100%',
      maxHeight: 300,
      backgroundColor: theme.colors.surfaceSunken,
      borderRadius: spacing.radiusMd,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    errorScroll: {
      flexGrow: 1,
      flexShrink: 1,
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
  })

const themedStyles = createThemedStyles(createStyles)
