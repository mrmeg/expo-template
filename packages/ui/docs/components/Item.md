---
components: [Item, ItemGroup, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions]
also: [ItemGroup]
use-for: "List and settings rows; `ItemGroup` groups them under a title"
instead-of: "Hand-rolled row `View`s; `ItemGroup`: Bordered or shadowed boxes around rows, a `Card` per row, hand-drawn dividers"
---

# Item

- Rows carry the screen's 16 pt inset themselves, and `ItemGroup` draws only inset hairlines, with no border, fill or horizontal padding. So the screen holding them takes `padded={false}`; padding it too indents every row twice.
- Give a row an icon (`ItemMedia`) only when it adds information, such as a file type, a status or a brand. Rows that differ by their text need none, and an icon on every row is noise.
- A `Switch`, `Checkbox` or `Toggle` in `ItemActions` takes the row's `ItemTitle` as its name; `useItemControlLabel` does the same for a custom control.
- A pressable row (`onPress`) is one button. `accessibilityHint` and `accessibilityActions` work on native only; a static row ignores the accessibility props.

## Minimal Examples

A flat settings screen: groups of full-width rows, a capped column on wide screens, no boxes.

```tsx
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Screen,
  Switch,
} from "@mrmeg/expo-ui/components";
import { spacing } from "@mrmeg/expo-ui/constants";

export function SettingsScreen({ onEditProfile, onSignOut }: { onEditProfile: () => void; onSignOut: () => void }) {
  const [push, setPush] = useState(true);

  return (
    // Under a Stack header, which owns the top inset. The rows carry the 16 pt inset.
    <Screen edges={["bottom"]} scroll padded={false} contentContainerStyle={styles.content}>
      <ItemGroup title="Account">
        <Item onPress={onEditProfile}>
          <ItemContent>
            <ItemTitle>Edit profile</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Icon name="chevron-right" size={18} color="mutedForeground" />
          </ItemActions>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle>Push notifications</ItemTitle>
            <ItemDescription>Replies and mentions</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Switch checked={push} onCheckedChange={setPush} />
          </ItemActions>
        </Item>
      </ItemGroup>

      <ItemGroup title="About" footer="Version 1.4.0">
        <Item>
          <ItemContent>
            <ItemTitle>Build</ItemTitle>
          </ItemContent>
          <ItemActions>
            <ItemDescription>2026.09.25</ItemDescription>
          </ItemActions>
        </Item>
      </ItemGroup>

      {/* Not a row, so it pads its own wrapper to the same 16 pt. */}
      <View style={styles.gutter}>
        <Button preset="destructive" fullWidth text="Sign out" onPress={onSignOut} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingVertical: spacing.md,
    gap: spacing.sectionSpacing,
  },
  gutter: {
    paddingHorizontal: spacing.screenPadding,
  },
});
```
