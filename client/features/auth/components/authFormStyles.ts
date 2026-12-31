import { StyleSheet } from "react-native";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";

/**
 * Stylesheet keys shared by `AuthFormCard` and the five auth forms.
 *
 * The forms used to carry ~60-line stylesheets that were ~80% identical; the
 * shell keys (`keyboardAvoid` … `footer`) belong to `AuthFormCard` and the rest
 * are the body keys more than one form needs. A form keeps a local
 * `createThemedStyles` block only for styles nothing else uses.
 *
 * Registered at module scope on purpose — see `createThemedStyles` for why
 * lazily-created themed styles break the exported web document's <head>.
 *
 * This module is part of the lazy auth-components chunk: only the components in
 * this folder may import it, and only statically. See ./index.ts.
 */
const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // --- AuthFormCard shell ---
    keyboardAvoid: {
      flex: 1,
    },
    embeddedContainer: {
      width: "100%",
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "center",
      paddingVertical: spacing.md,
    },
    // The form lies flat on the screen gutter: the wrapper owns the one
    // horizontal inset and caps the column at 400 pt of content.
    formWrapper: {
      width: "100%",
      maxWidth: 400 + spacing.screenPadding * 2,
      alignSelf: "center",
      paddingHorizontal: spacing.screenPadding,
    },
    logoContainer: {
      alignItems: "flex-start",
      marginBottom: spacing.lg,
    },
    header: {
      gap: spacing.xs,
      marginBottom: spacing.lg,
    },
    title: {
      color: theme.colors.text,
    },
    description: {
      color: theme.colors.textDim,
    },
    content: {
      gap: spacing.md,
    },
    error: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.sm,
    },
    // The icon is red and the words are not: they have to read, not alarm.
    errorText: {
      flex: 1,
      minWidth: 0,
      color: theme.colors.text,
    },
    footer: {
      flexDirection: "row",
      // At a large text size the sentence and its link are wider than the
      // screen together: the link moves to its own line instead of running
      // off the edge.
      flexWrap: "wrap",
      // The link owns a 44 pt row; centre the sentence beside it on that row.
      alignItems: "center",
      marginTop: spacing.md,
    },

    // --- Form bodies ---
    /** As tall as the button, and on the page's own ground, so its edge shows on a sheet and a dialog too. */
    field: {
      minHeight: 48,
      backgroundColor: theme.colors.background,
    },
    /** A box of the code: the same ground as `field`. */
    codeCell: {
      backgroundColor: theme.colors.background,
    },
    /** Tappable text: "Forgot password?", "Sign up", "Back to sign in". */
    linkText: {
      color: theme.colors.link,
    },
    /** Secondary copy: a footer's question, the "or", what a password needs. */
    mutedText: {
      color: theme.colors.textDim,
    },
    /** "or" divider above the social buttons (sign-in and sign-up). */
    separatorRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
    },
    separatorLine: {
      flex: 1,
      height: 1,
      backgroundColor: theme.colors.border,
    },
    socialButtons: {
      gap: spacing.sm,
    },
  });

export const authFormStyles = createThemedStyles(createStyles);
