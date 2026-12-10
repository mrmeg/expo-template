---
components: [ThemeSelector]
use-for: "System, light or dark switch wired to the theme store"
instead-of: "Three radio rows or a hand-rolled theme picker"
---

# ThemeSelector

A settings screen picks the theme in one row: `ThemeSelector` in the row's `ItemActions`, with translated `labels`. It reads and writes `useThemeStore`, so it needs no state of its own.

Contrast (`standard` or `more`) is a separate preference. Show it as a `Switch` in its own row reading `useTheme().contrast === "more"`. On toggle, store `"system"` when the choice equals the device's level, so a later OS change still applies:

```tsx
const { contrast, setContrast } = useTheme();
const systemContrast = useThemeStore((s) => s.systemContrast);
const onContrastChange = (checked: boolean) => {
  const desired = checked ? "more" : "standard";
  setContrast(desired === systemContrast ? "system" : desired);
};
```
