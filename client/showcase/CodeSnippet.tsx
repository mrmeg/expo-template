/**
 * Copyable code block for the component detail screen.
 *
 * Mockup 05 frame 3 shows a syntax-tinted snippet in the detail sheet; there's
 * no tokenizer in the app, so this renders monospaced plain text on the muted
 * surface and puts the value in a copy button instead. The snippet is what an
 * adopter actually needs — an import line plus a usage example — so it's a
 * single string, copied verbatim.
 *
 * Code of more than one line scrolls sideways instead of wrapping. Wrapped
 * code loses its indentation, and nested JSX on a phone turned into a ragged
 * paragraph; a sideways scroll keeps every line where its nesting puts it. A
 * single line (an import, a folder path) has no nesting to lose, so it wraps
 * and stays in view whole.
 */

import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { MonoText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

import { useClipboard } from "@/client/hooks/useClipboard";
import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";

interface CodeSnippetProps {
  /** Small label above the block, e.g. "Import" or "Usage". */
  label: string;
  /** The exact text copied to the clipboard. */
  code: string;
  testID?: string;
}

export function CodeSnippet({ label, code, testID }: CodeSnippetProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const { copy, copied } = useClipboard();

  return (
    <View style={styles.wrapper} testID={testID}>
      <View style={styles.header}>
        <SansSerifText semantic="eyebrow" style={styles.label}>{label}</SansSerifText>
        <Pressable
          onPress={() => copy(code)}
          onPressIn={blurActiveElementOnWeb}
          accessibilityRole="button"
          accessibilityLabel={`Copy ${label.toLowerCase()}`}
          testID={testID ? `${testID}-copy` : undefined}
          style={[styles.copy, Platform.OS === "web" ? { cursor: "pointer" as never } : null]}
        >
          <Icon
            name={copied ? "check" : "copy"}
            size={13}
            color={copied ? theme.colors.success : theme.colors.mutedForeground}
          />
          <SansSerifText size="sm" style={styles.copyText}>
            {copied ? "Copied" : "Copy"}
          </SansSerifText>
        </Pressable>
      </View>
      {code.includes("\n") ? (
        <ScrollView
          horizontal
          style={styles.block}
          contentContainerStyle={styles.blockContent}
          // A region that scrolls has to be reachable without a pointer.
          {...(Platform.OS === "web" ? { tabIndex: 0, role: "group", "aria-label": `${label} code` } : null)}
        >
          <MonoText size="sm" style={styles.code} selectable>
            {code}
          </MonoText>
        </ScrollView>
      ) : (
        <View style={[styles.block, styles.blockContent]}>
          <MonoText size="sm" style={styles.code} selectable>
            {code}
          </MonoText>
        </View>
      )}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    wrapper: {},
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    label: {
      color: theme.colors.mutedForeground,
    },
    copy: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs,
      // A full touch target in layout, not `hitSlop`: the header row is no
      // taller than the button, and Android drops a touch outside the parent.
      minHeight: spacing.touchTarget,
      paddingLeft: spacing.sm,
    },
    copyText: {
      color: theme.colors.mutedForeground,
    },
    block: {
      // Its own height only: a horizontal scroller would otherwise stretch.
      flexGrow: 0,
      backgroundColor: theme.colors.muted,
      borderRadius: spacing.radiusSm,
      borderWidth: 1,
      borderColor: theme.colors.borderStrong,
    },
    blockContent: {
      padding: spacing.sm + 2,
    },
    code: {
      color: theme.colors.foreground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
