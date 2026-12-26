/**
 * Playgrounds for the components people press: buttons, switches, badges.
 *
 * This file is the reference for the others in this folder. The pattern:
 *
 * - `controls` lists the props worth changing, in the order a reader reaches
 *   for them (the preset before the size, states last).
 * - `render` draws the real component from those values. A controlled
 *   component keeps its own state in a small wrapper (`SwitchDemo`) so the
 *   stage instance works when pressed.
 * - `code` prints what `render` draws through `jsx()`, with the component's
 *   own defaults so a prop left alone is not printed. State the snippet needs
 *   goes above the element, as a person would write it.
 */

import React from "react";
import { View } from "react-native";
import { Badge } from "@mrmeg/expo-ui/components/Badge";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { Switch } from "@mrmeg/expo-ui/components/Switch";

import { pressed } from "../samples";
import { choice, definePlayground, jsx, raw, text, toggle, type AnyPlayground } from "../playground";

function SwitchDemo({ variant, disabled, loading }: { variant: "default" | "ios"; disabled: boolean; loading: boolean }) {
  const [checked, setChecked] = React.useState(true);
  return (
    <Switch
      checked={checked}
      onCheckedChange={setChecked}
      variant={variant}
      disabled={disabled}
      loading={loading}
      accessibilityLabel="Notifications"
    />
  );
}

export const ACTION_PLAYGROUNDS: Record<string, AnyPlayground> = {
  Button: definePlayground({
    layout: "fill",
    controls: {
      preset: choice("Preset", ["default", "outline", "ghost", "secondary", "destructive", "link"]),
      size: choice("Size", ["sm", "md", "lg"], "md"),
      text: text("Text", "Save changes"),
      loading: toggle("Loading"),
      disabled: toggle("Disabled"),
      fullWidth: toggle("Full width"),
    },
    render: ({ preset, size, text: label, loading, disabled, fullWidth }) => (
      // A row, because the button sets its own `alignSelf` and that would
      // override a column's `alignItems`.
      <View style={{ flexDirection: "row", justifyContent: "center" }}>
        <Button
          preset={preset}
          size={size}
          text={label}
          loading={loading}
          disabled={disabled}
          fullWidth={fullWidth}
          onPress={pressed(label)}
        />
      </View>
    ),
    code: ({ preset, size, text: label, loading, disabled, fullWidth }) =>
      jsx(
        "Button",
        { preset, size, text: label, loading, disabled, fullWidth, onPress: raw("handleSave") },
        { defaults: { preset: "default", size: "md", loading: false, disabled: false, fullWidth: false } },
      ),
  }),

  IconButton: definePlayground({
    controls: {
      preset: choice("Preset", ["ghost", "outline", "default", "secondary", "destructive"]),
      size: choice("Size", ["sm", "md", "lg"], "md"),
      shape: choice("Shape", ["square", "circle"]),
      disabled: toggle("Disabled"),
    },
    render: ({ preset, size, shape, disabled }) => (
      <IconButton
        icon="share"
        accessibilityLabel="Share"
        preset={preset}
        size={size}
        shape={shape}
        disabled={disabled}
        onPress={pressed("Share")}
      />
    ),
    code: ({ preset, size, shape, disabled }) =>
      jsx(
        "IconButton",
        { icon: "share", accessibilityLabel: "Share", preset, size, shape, disabled, onPress: raw("share") },
        { defaults: { preset: "ghost", size: "md", shape: "square", disabled: false } },
      ),
  }),

  Badge: definePlayground({
    controls: {
      variant: choice("Variant", ["default", "secondary", "outline", "destructive", "tinted"]),
      tone: choice("Tone", ["neutral", "success", "warning", "info", "destructive"]),
      text: text("Text", "Active"),
    },
    render: ({ variant, tone, text: label }) => <Badge variant={variant} tone={tone} text={label} />,
    code: ({ variant, tone, text: label }) =>
      jsx(
        "Badge",
        // `tone` only changes a tinted badge, so the snippet leaves it out elsewhere.
        { variant, tone: variant === "tinted" ? tone : undefined, text: label },
        { defaults: { variant: "default", tone: "neutral" } },
      ),
  }),

  Switch: definePlayground({
    controls: {
      variant: choice("Variant", ["default", "ios"]),
      loading: toggle("Loading"),
      disabled: toggle("Disabled"),
    },
    render: ({ variant, loading, disabled }) => <SwitchDemo variant={variant} loading={loading} disabled={disabled} />,
    code: ({ variant, loading, disabled }) =>
      `const [enabled, setEnabled] = useState(true);\n\n${jsx(
        "Switch",
        { checked: raw("enabled"), onCheckedChange: raw("setEnabled"), variant, loading, disabled },
        { defaults: { variant: "default", loading: false, disabled: false } },
      )}`,
  }),
};
