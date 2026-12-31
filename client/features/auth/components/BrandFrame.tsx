import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing, type Theme } from "@mrmeg/expo-ui/constants";

/**
 * The template's mark (`assets/brand/mark.svg`) drawn with views: a frame with the
 * accent dot on its corner. As `mark` it is the logo beside the name; as `panel` the
 * same frame is large enough to hold what an account keeps. The template's own, so
 * `signInFace.tsx` leaves it out of an app with a name.
 */
export function BrandFrame({ size, children }: { size: keyof typeof SIZES; children?: ReactNode }) {
  const { theme } = useTheme();
  const styles = themedStyles(theme)[size];
  return (
    <View style={styles.box} aria-hidden={size === "mark"}>
      <View style={styles.frame}>{children}</View>
      <View style={styles.dot} />
    </View>
  );
}

/** `reach`: how far the dot sits outside the frame's corner. The gap around it is drawn in the ground's color. */
const SIZES = {
  mark: { stroke: 2.5, radius: 6, dot: 8, gap: 1.5, reach: 2 },
  panel: { stroke: 5, radius: 32, dot: 28, gap: 8, reach: 4 },
} as const;

const createStyles = (theme: Theme) => {
  const at = (size: keyof typeof SIZES) => {
    const { stroke, radius, dot, gap, reach } = SIZES[size];
    return StyleSheet.create({
      box: size === "mark" ? { width: 22, height: 22 } : { width: "100%" },
      frame: {
        borderWidth: stroke,
        borderRadius: radius,
        borderColor: theme.colors.text,
        ...(size === "mark" ? { flex: 1 } : { padding: spacing.lg, paddingBottom: spacing.xl }),
      },
      dot: {
        position: "absolute",
        right: -reach - gap,
        bottom: -reach - gap,
        width: dot + gap * 2,
        height: dot + gap * 2,
        borderRadius: dot / 2 + gap,
        borderWidth: gap,
        borderColor: theme.colors.background,
        backgroundColor: theme.colors.accent,
      },
    });
  };
  return { mark: at("mark"), panel: at("panel") };
};

const themedStyles = createThemedStyles(createStyles);
