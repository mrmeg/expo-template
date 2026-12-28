import { View, type ViewStyle } from "react-native";
import { SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { useTheme, useTreatment, withAlpha } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing, type Theme } from "@mrmeg/expo-ui/constants";

import { getAppName, isNamedApp } from "@/client/lib/identity";

/**
 * The name in the web shell's top bar and sidebar: the app's own once it has
 * one, plain, and the kit's with its accent dot until then. An app with a logo
 * draws it here.
 */
export function Wordmark() {
  const { theme } = useTheme();
  const glassChrome = useTreatment("chrome") === "glass";
  const styles = themedStyles(theme);
  if (isNamedApp()) {
    return <SansSerifBoldText size="base" style={styles.text}>{getAppName()}</SansSerifBoldText>;
  }
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.dot,
          glassChrome
            ? ({ boxShadow: `0px 0px 8px ${withAlpha(theme.colors.accent, 0.55)}` } as ViewStyle)
            : null,
        ]}
      />
      <SansSerifBoldText size="base" style={styles.text}>@mrmeg/expo-ui</SansSerifBoldText>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  ({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.accent,
    },
    text: {
      flexShrink: 1,
      color: theme.colors.text,
    },
  }) as const;

const themedStyles = createThemedStyles(createStyles);
