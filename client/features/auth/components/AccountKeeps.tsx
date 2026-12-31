import { StyleSheet, View } from "react-native";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing, type Theme } from "@mrmeg/expo-ui/constants";
import { headingProps } from "@/client/lib/headingProps";

export interface AccountKeepsProps {
  title: string;
  /** What a person loses without an account, each true today. Two or three. */
  lines: { title: string; detail?: string }[];
}

/** What an account is for, in words. For an app with something to show, show that instead. */
export function AccountKeeps({ title, lines }: AccountKeepsProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  return (
    <View style={styles.keeps}>
      <SansSerifBoldText size="lg" {...headingProps(2)}>{title}</SansSerifBoldText>
      {lines.map((line) => (
        <View key={line.title} style={styles.line}>
          <SansSerifText size="body" fontWeight="medium">{line.title}</SansSerifText>
          {line.detail ? <SansSerifText size="base" style={styles.detail}>{line.detail}</SansSerifText> : null}
        </View>
      ))}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    keeps: {
      gap: spacing.md,
    },
    line: {
      gap: spacing.xxs,
    },
    detail: {
      color: theme.colors.textDim,
    },
  });

const themedStyles = createThemedStyles(createStyles);
