import React, { ReactNode } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { RadioGroup, RadioGroupItem } from "@mrmeg/expo-ui/components/RadioGroup";
import { ThemeSelector, type ThemeSelectorLabels } from "@mrmeg/expo-ui/components/ThemeSelector";
import {
  Item,
  ItemGroup,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@mrmeg/expo-ui/components/Item";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SettingsItemBase {
  /**
   * A leading glyph. Give one only when it tells rows apart at a glance (a
   * category, a service); rows that differ by their label need none.
   */
  icon?: IconName;
  label: string;
}

export interface SettingsNavigateItem extends SettingsItemBase {
  type: "navigate";
  value?: string;
  onPress: () => void;
}

export interface SettingsToggleItem extends SettingsItemBase {
  type: "toggle";
  value: boolean;
  onValueChange: (value: boolean) => void;
}

export interface SettingsSelectItem extends SettingsItemBase {
  type: "select";
  options: { value: string; label: string }[];
  selectedValue: string;
  onSelect: (value: string) => void;
}

/** One row that switches System / Light / Dark through the theme store. */
export interface SettingsAppearanceItem extends SettingsItemBase {
  type: "appearance";
  /** Translated segment labels (screen readers). */
  labels?: Partial<ThemeSelectorLabels>;
}

export interface SettingsInfoItem extends SettingsItemBase {
  type: "info";
  value: string;
}

export interface SettingsDestructiveItem extends SettingsItemBase {
  type: "destructive";
  onPress: () => void;
}

export type SettingsItem =
  | SettingsNavigateItem
  | SettingsToggleItem
  | SettingsSelectItem
  | SettingsAppearanceItem
  | SettingsInfoItem
  | SettingsDestructiveItem;

export interface SettingsSection {
  title: string;
  footer?: string;
  items: SettingsItem[];
}

export interface SettingsScreenProps {
  sections: SettingsSection[];
  header?: ReactNode;
  /**
   * Safe-area edges this screen owns (see `Screen`). Defaults to the bottom
   * only: the demos sit under a Stack header, which insets the top.
   */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SettingsScreen({ sections, header, edges = ["bottom"], style: styleOverride }: SettingsScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  // One element per row; a select item is one row holding its radio group.
  const renderRows = (item: SettingsItem): React.ReactElement[] => {
    switch (item.type) {
    case "navigate":
      return [
        <Item key={item.label} onPress={item.onPress}>
          {item.icon && <ItemMedia icon={item.icon} iconColor="foreground" />}
          <ItemContent>
            <ItemTitle>{item.label}</ItemTitle>
          </ItemContent>
          <ItemActions>
            {item.value && <ItemDescription>{item.value}</ItemDescription>}
            <Icon name="chevron-right" color={theme.colors.mutedForeground} size={20} />
          </ItemActions>
        </Item>,
      ];

    case "toggle":
      return [
        <Item key={item.label}>
          {item.icon && <ItemMedia icon={item.icon} iconColor="foreground" />}
          <ItemContent>
            <ItemTitle>{item.label}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Switch checked={item.value} onCheckedChange={item.onValueChange} />
          </ItemActions>
        </Item>,
      ];

    case "select":
      // The kit's radio group: radio roles, the checked state, arrow keys on
      // web, and a 44 pt row per option with the label inside the target.
      return [
        <View key={item.label} style={styles.radioRow}>
          <RadioGroup
            value={item.selectedValue}
            onValueChange={item.onSelect}
            accessibilityLabel={item.label}
          >
            {item.options.map((option) => (
              <RadioGroupItem
                key={option.value}
                value={option.value}
                label={option.label}
              />
            ))}
          </RadioGroup>
        </View>,
      ];

    case "appearance":
      return [
        <Item key={item.label}>
          {item.icon && <ItemMedia icon={item.icon} iconColor="foreground" />}
          <ItemContent>
            <ItemTitle>{item.label}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ThemeSelector labels={item.labels} />
          </ItemActions>
        </Item>,
      ];

    case "info":
      return [
        <Item key={item.label}>
          {item.icon && <ItemMedia icon={item.icon} iconColor="foreground" />}
          <ItemContent>
            <ItemTitle>{item.label}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemDescription>{item.value}</ItemDescription>
          </ItemActions>
        </Item>,
      ];

    case "destructive":
      return [
        <Item key={item.label} onPress={item.onPress}>
          {item.icon && <ItemMedia icon={item.icon} iconColor="destructive" />}
          <ItemContent>
            <ItemTitle style={{ color: theme.colors.destructive }}>{item.label}</ItemTitle>
          </ItemContent>
        </Item>,
      ];
    }
  };

  return (
    <Screen
      edges={edges}
      scroll
      scrollComponent={NativeHeaderScrollView}
      padded={false}
      style={styleOverride}
      contentContainerStyle={styles.content}
      scrollProps={{ showsVerticalScrollIndicator: false }}
      testID="settings-screen"
    >
        {/* Rows carry the screen's 16pt inset themselves, so only the
            free-form header gets horizontal padding. */}
        {header ? <View style={styles.header}>{header}</View> : null}

        {sections.map((section) => (
          <ItemGroup key={section.title} title={section.title} footer={section.footer}>
            {section.items.flatMap(renderRows)}
          </ItemGroup>
        ))}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

// Wide screens cap and centre the column instead of boxing it.
const MAX_CONTENT_WIDTH = 640;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      width: "100%",
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: "center",
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
      gap: spacing.sectionSpacing,
    },
    header: {
      paddingHorizontal: spacing.screenPadding,
    },
    // A select is one row of the group: the radios sit on the row inset.
    radioRow: {
      paddingHorizontal: spacing.rowPaddingX,
    },
  });

const themedStyles = createThemedStyles(createStyles);
