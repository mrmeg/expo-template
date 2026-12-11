import React from "react";
import { SegmentedControl } from "@mrmeg/expo-ui/components/SegmentedControl";
import { useTheme } from "@mrmeg/expo-ui/hooks";

type ThemePreference = "system" | "light" | "dark";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
const LABELS = OPTIONS.map((option) => option.label);

/**
 * The lab screens' theme switch: the kit's `SegmentedControl` over the three
 * preferences, so the selected one is visible and announced, and each segment
 * is a 44 pt target (`size="lg"`).
 */
export function ThemeToggle() {
  const { currentTheme, setTheme } = useTheme();

  return (
    <SegmentedControl
      size="lg"
      values={LABELS}
      value={OPTIONS.find((option) => option.value === currentTheme)?.label}
      onValueChange={(label) => {
        const next = OPTIONS.find((option) => option.label === label);
        if (next) setTheme(next.value);
      }}
    />
  );
}
