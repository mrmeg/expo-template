import React from "react";
import { StatsScreen, type StatsMetric } from "./Screen";

const METRICS: StatsMetric[] = [
  { label: "Revenue", value: "48.2", unit: "k" },
  { label: "Active users", value: "9,842" },
  { label: "Churn rate", value: "2.3", unit: "%" },
  { label: "Avg. session", value: "6m 12s" },
];

export default function ScreenStatsDemo() {
  return (
    <StatsScreen
      title="Sample figures"
      description="Placeholder numbers that show the layout. Replace them with your own data."
      stats={METRICS}
      footerNote="Sample data."
    />
  );
}
