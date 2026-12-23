import React, { useState } from "react";
import { View, StyleSheet } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { notify } from "@mrmeg/expo-ui/state";
import {
  DashboardScreen,
  type MetricCard,
  type DashboardSection,
  type ActivityItem,
  type DashboardDateRange,
} from "./Screen";
import type { Theme } from "@mrmeg/expo-ui/constants";

// Placeholder numbers; the screen labels them as samples.
const METRICS: MetricCard[] = [
  { label: "Revenue", value: "$12,450" },
  { label: "Users", value: "1,234" },
  { label: "Orders", value: "89" },
  { label: "Conversion", value: "4.2%" },
];

const ACTIVITY_FEED: ActivityItem[] = [
  {
    id: "a1",
    icon: "user-plus",
    title: "New user registered",
    description: "emma.wilson@example.com signed up",
    timestamp: "2m ago",
  },
  {
    id: "a2",
    icon: "shopping-cart",
    title: "Order #1042 placed",
    description: "3 items totaling $89.99",
    timestamp: "18m ago",
  },
  {
    id: "a3",
    icon: "credit-card",
    title: "Payment received",
    description: "$249.00 from Acme Corp",
    timestamp: "1h ago",
  },
  {
    id: "a4",
    icon: "triangle-exclamation-point",
    title: "Inventory low",
    description: "Widget Pro has 3 units remaining",
    timestamp: "2h ago",
  },
  {
    id: "a5",
    icon: "package",
    title: "Order #1039 shipped",
    description: "Tracking number sent to the customer",
    timestamp: "4h ago",
  },
];

const DATE_RANGE_OPTIONS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

// Section content sits on the section's gutter as plain copy: a bordered,
// padded box here would inset it a second time.
function PlaceholderNote({ text, theme }: { text: string; theme: Theme }) {
  const styles = themedStyles(theme);
  return (
    <View style={styles.placeholder}>
      <SansSerifText size="base" style={styles.placeholderText}>{text}</SansSerifText>
    </View>
  );
}

export default function ScreenDashboardDemo() {
  const { theme } = useTheme();
  const [selectedRange, setSelectedRange] = useState("7d");

  const dateRange: DashboardDateRange = {
    options: DATE_RANGE_OPTIONS,
    selected: selectedRange,
    onSelect: setSelectedRange,
  };

  const sections: DashboardSection[] = [
    {
      title: "Top products",
      viewAllLabel: "View all",
      onViewAll: () => notify.info("You pressed View all", { messages: ["Top products"] }),
      content: (
        <PlaceholderNote
          text="Product performance breakdown will appear here. Connect your data source to populate this section."
          theme={theme}
        />
      ),
    },
    {
      title: "Customer insights",
      viewAllLabel: "Details",
      onViewAll: () => notify.info("You pressed Details", { messages: ["Customer insights"] }),
      content: (
        <PlaceholderNote
          text="Customer demographics and behavior analytics. Integrate your analytics provider to see real data."
          theme={theme}
        />
      ),
    },
  ];

  return (
    <DashboardScreen
      title="Dashboard"
      metrics={METRICS}
      metricsNote="Sample figures. Connect your data source to show real ones."
      dateRange={dateRange}
      sections={sections}
      activityFeed={ACTIVITY_FEED}
      activityTitle="Recent activity"
    />
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    placeholder: {
      minHeight: 80,
      justifyContent: "center",
    },
    placeholderText: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
