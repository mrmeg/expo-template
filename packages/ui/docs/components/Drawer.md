---
components: [Drawer, DrawerTrigger, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerClose, DrawerToggleCollapse]
use-for: "Side panels and drawer navigation"
instead-of: "Custom sliding panels"
---

# Drawer

- `Drawer.Header` takes `icon`, `title`, and `action` slots for a compact app-brand row; put `Drawer.ToggleCollapse` in `action` for a trailing rail control. `Drawer.Content` owns safe-area top/bottom padding — do not duplicate it in children.

## Minimal Examples

```tsx
import { Drawer, Icon } from "@mrmeg/expo-ui/components";
import { Image } from "@mrmeg/expo-ui/components/Image";

<Drawer.Header
  icon={<Image source={appLogo} alt="" style={{ width: 24, height: 24 }} />}
  title={appName}
  action={
    <Drawer.ToggleCollapse>
      <Icon name="panel-left" decorative />
    </Drawer.ToggleCollapse>
  }
/>
```
