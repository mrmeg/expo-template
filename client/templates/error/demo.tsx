import React, { useState } from "react";
import { View, StyleSheet, Alert, Platform } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import { StyledText } from "@mrmeg/expo-ui/components/StyledText";
import { ToggleGroup, ToggleGroupItem } from "@mrmeg/expo-ui/components/ToggleGroup";
import { ErrorScreen, type ErrorVariant } from "./Screen";

const VARIANTS: { key: ErrorVariant; label: string }[] = [
  { key: "not-found", label: "Not found" },
  { key: "offline", label: "Offline" },
  { key: "maintenance", label: "Maintenance" },
  { key: "permission-denied", label: "Permission" },
  { key: "generic", label: "Generic" },
];

function showAlert(msg: string) {
  if (Platform.OS === "web") {
    window.alert(msg);
  } else {
    Alert.alert(msg);
  }
}

export default function ScreenErrorDemo() {
  const [variant, setVariant] = useState<ErrorVariant>("generic");

  // The picker is the screen's header slot, so it sits inside the same insets
  // as the message: below the Stack header (Screen adds its height when the
  // header overlays the content) and clear of the home indicator.
  const picker = (
    <View style={styles.picker}>
      <ToggleGroup
        type="single"
        variant="chip"
        size="lg"
        value={variant}
        onValueChange={(next) => {
          if (next) setVariant(next as ErrorVariant);
        }}
        accessibilityLabel="Error type"
      >
        {VARIANTS.map((v) => (
          <ToggleGroupItem key={v.key} value={v.key}>
            <StyledText>{v.label}</StyledText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </View>
  );

  return (
    <ErrorScreen
      edges={["bottom"]}
      header={picker}
      variant={variant}
      estimatedReturn={variant === "maintenance" ? "Back by 3:00 PM EST" : undefined}
      primaryAction={{
        label: "Try again",
        onPress: () => showAlert(`"Try again" pressed in the "${variant}" state`),
      }}
      secondaryAction={{
        label: "Go home",
        onPress: () => showAlert("Navigate home"),
      }}
    />
  );
}

const styles = StyleSheet.create({
  picker: {
    paddingTop: spacing.md,
  },
});
