---
components: [Drawer, DrawerTrigger, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerClose, DrawerToggleCollapse]
use-for: "Side panels and drawer navigation"
instead-of: "Custom sliding panels"
---

# Drawer

`Drawer.Content` owns the safe-area padding at the top and bottom; padding the children for it too doubles the gap.

An open overlay drawer closes on the backdrop, a swipe, Android Back and (on web) Escape, each through `onOpenChange(false)`. The `rail` variant is docked, not modal, so none of them apply to it.
