---
components: [Icon]
use-for: "Registered Lucide glyphs or custom art with theme tokens"
instead-of: "Raw vector icons with hardcoded colors"
---

# Icon

- `name` is typed to the package's built-in names plus the ones the app registers. A missing name is a type error: run `bunx expo-ui-icons add <name>`, which writes it to `client/icons.json`, maps an alias such as `home` to `house`, and regenerates the glyph module (`client/icons.generated.ts`). The app imports that module and calls `registerIcons(appIcons)` once, at module scope, in its root layout. Importing an icon library instead ships a second icon set and skips the theme colors.
- Check a name that arrives at runtime with `isIconName`.
- For art that is not a Lucide icon, pass `component` (an `IconComponent` taking `size` and `color`).
