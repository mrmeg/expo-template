---
components: [ThemeSelector]
use-for: "System, light or dark switch wired to the theme store"
instead-of: "Three radio rows or a hand-rolled theme picker"
---

# ThemeSelector

A settings screen picks the theme in one row: `ThemeSelector` in the row's `ItemActions`, with default labels translated through `configureExpoUiI18n` (`theme.system`, `theme.light`, `theme.dark`) or overridden with `labels`. It reads and writes `useThemeStore`, so it needs no state of its own.

The selected segment is the kit's raised pill, the same as `SegmentedControl`'s default, and the labels (with `showLabels`) are the `base` text step, so they grow with the system text size and shrink before they are cut in a fixed-width segment.

Contrast (`standard` or `more`) is a separate preference. Show it as a `Switch` in its own row reading `useTheme().contrast === "more"`. On toggle, store `"system"` when the choice equals the device's level, so a later OS change still applies:

```tsx
const { contrast, setContrast } = useTheme();
const systemContrast = useThemeStore((s) => s.systemContrast);
const onContrastChange = (checked: boolean) => {
  const desired = checked ? "more" : "standard";
  setContrast(desired === systemContrast ? "system" : desired);
};
```

The compact (icon-only) track is as wide as its segments and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `showLabels` to stretch the track to the parent's width, or `style={{ alignSelf }}` to place it whatever the parent says. When `style` is measured against the parent (`flex`, `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width, height or margin, or `position: "absolute"`), the track is laid out as a direct child of the parent and sits at the start unless you also pass `alignSelf`.
