import { StyleSheet, View } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";

/**
 * A made-up public pool, Harbour Baths, for the demos whose main slot takes a
 * real piece of a product. An app puts its own there.
 */

const LANES = 8;

interface Session {
  time: string;
  name: string;
  free: number;
}

const SESSIONS: Session[] = [
  { time: "06:30", name: "Early lanes", free: 5 },
  { time: "09:00", name: "Swim school", free: 2 },
  { time: "12:00", name: "Lunch lanes", free: 6 },
  { time: "18:00", name: "Club training", free: 1 },
];

/** Today at the pool: which lanes are free in each session. */
export function LanesToday({ sessions = SESSIONS.length }: { sessions?: number }) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  return (
    <View>
      <View style={styles.heading}>
        <SansSerifBoldText>Free lanes today</SansSerifBoldText>
        <SansSerifText size="sm" style={styles.quiet}>Sample times</SansSerifText>
      </View>
      {SESSIONS.slice(0, sessions).map(({ time, name, free }) => (
        <View key={time} style={styles.session} accessible accessibilityLabel={`${time}, ${name}, ${free} of ${LANES} lanes free`}>
          <SansSerifText style={styles.time}>{time}</SansSerifText>
          <View style={styles.detail}>
            <View style={styles.names}>
              <SansSerifText>{name}</SansSerifText>
              <SansSerifText size="sm" style={styles.quiet}>{`${free} free`}</SansSerifText>
            </View>
            <View style={styles.lanes}>
              {Array.from({ length: LANES }, (_, lane) => (
                <View key={lane} style={[styles.lane, lane < free ? styles.free : styles.taken]} />
              ))}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** What a session costs. */
export function PoolPrices() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  return (
    <View>
      <View style={styles.heading}>
        <SansSerifBoldText>One swim</SansSerifBoldText>
        <SansSerifText size="sm" style={styles.quiet}>Sample prices</SansSerifText>
      </View>
      {[
        ["Adult", "£4.80"],
        ["Under 16", "£2.40"],
        ["Over 65", "£3.10"],
      ].map(([who, price]) => (
        <View key={who} style={styles.price}>
          <SansSerifText>{who}</SansSerifText>
          <SansSerifText style={styles.figure}>{price}</SansSerifText>
        </View>
      ))}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    heading: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      alignItems: "baseline",
      columnGap: spacing.sm,
      paddingBottom: spacing.sm,
    },
    quiet: { color: theme.colors.mutedForeground },
    session: {
      flexDirection: "row",
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    time: { fontVariant: ["tabular-nums"] },
    detail: { flex: 1, gap: spacing.xs },
    names: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: spacing.sm },
    lanes: { flexDirection: "row", gap: spacing.xxs },
    lane: { flex: 1, height: 10 },
    free: { backgroundColor: theme.colors.primary },
    taken: { backgroundColor: theme.colors.borderStrong, opacity: 0.6 },
    price: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingVertical: spacing.sm,
    },
    figure: { fontVariant: ["tabular-nums"] },
  });

const themedStyles = createThemedStyles(createStyles);
