import React from "react";
import { View, StyleProp, ViewStyle } from "react-native";
import { Card } from "./Card";
import { EyebrowText, StyledText } from "./StyledText";
import { Icon, type IconName } from "./Icon";
import { useTheme } from "../hooks/useTheme";
import { spacing } from "../constants/spacing";

export type StatChangeDirection = "up" | "down" | "neutral";

export interface StatCardChange {
  /** Signed change text, e.g. "+12.5%" or "-3 orders". */
  value: string;
  /** Visual direction — drives color and (for up/down) a trend icon. */
  direction: StatChangeDirection;
}

export interface StatCardProps {
  /** Small label describing the stat; its case follows the `eyebrow` treatment. */
  label: string;
  /** The headline stat value. */
  value: string | number;
  /** Optional unit suffix rendered smaller and muted next to the value. */
  unit?: string;
  /** Optional signed change line below the value. */
  change?: StatCardChange;
  /**
   * Optional icon (Lucide), rendered beside the label. Pass one only when it
   * encodes a category (a currency, a channel); a decorative icon on every
   * tile adds noise.
   */
  icon?: IconName;
  /** Makes the card pressable with scale feedback (delegates to Card). */
  onPress?: () => void;
  /** Custom style override for the outer card. */
  style?: StyleProp<ViewStyle>;
}

// Only "up"/"down" get a directional trend icon — "neutral" is text-only.
const DIRECTION_ICON: Record<"up" | "down", IconName> = {
  up: "trending-up",
  down: "trending-down",
};

/**
 * StatCard
 *
 * Dashboard stat idiom: a small label (its case follows the `eyebrow` treatment), a large
 * tabular-nums value (with an optional muted unit suffix), and an optional
 * signed change line (success/destructive/muted by direction). Builds on
 * `Card` for the container, default shadow, and press feedback, so it follows
 * Card's rule: a tile in a collection (a scrolling metrics rail) or one
 * tappable metric, not a box around every number on a summary screen.
 *
 * Pass `change` only for a real, measured comparison; never invent a delta
 * to fill the tile.
 *
 * @example
 * ```tsx
 * <StatCard label="Open orders" value="14" unit="to ship" />
 * ```
 */
export function StatCard({ label, value, unit, change, icon, onPress, style }: StatCardProps) {
  const { theme } = useTheme();

  const changeColor = !change
    ? undefined
    : change.direction === "up"
      ? theme.colors.success
      : change.direction === "down"
        ? theme.colors.destructive
        : theme.colors.textDim;

  return (
    <Card onPress={onPress} style={style}>
      <View style={{ padding: spacing.cardPadding, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          {/* The `eyebrow` role owns the case: sentence as written, or the
              classic UPPERCASE overline (+0.08em @ 12px). */}
          <EyebrowText selectable={false} style={{ color: theme.colors.textDim }}>
            {label}
          </EyebrowText>
          {!!icon && <Icon name={icon} size={spacing.iconSm} color={theme.colors.mutedForeground} decorative />}
        </View>

        <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
          <StyledText
            selectable={false}
            size="xxl"
            fontWeight="bold"
            style={{ color: theme.colors.foreground, fontVariant: ["tabular-nums"] }}
          >
            {value}
          </StyledText>
          {!!unit && (
            <StyledText
              selectable={false}
              size="base"
              style={{ color: theme.colors.textDim, marginLeft: spacing.xxs, marginBottom: 2 }}
            >
              {unit}
            </StyledText>
          )}
        </View>

        {!!change && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
            {change.direction !== "neutral" && (
              <Icon
                name={DIRECTION_ICON[change.direction]}
                size={spacing.iconXs}
                color={changeColor}
                decorative
              />
            )}
            <StyledText selectable={false} size="sm" style={{ color: changeColor }}>
              {change.value}
            </StyledText>
          </View>
        )}
      </View>
    </Card>
  );
}
