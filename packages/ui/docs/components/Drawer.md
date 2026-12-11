---
components: [Drawer, DrawerTrigger, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerClose, DrawerToggleCollapse]
use-for: "Side panels and drawer navigation"
instead-of: "Custom sliding panels"
---

# Drawer

`Drawer.Content` owns the safe-area padding at the top and bottom; padding the children for it too doubles the gap.

An open overlay drawer closes on the backdrop, a swipe, Android Back and (on web) Escape, each through `onOpenChange(false)`. The `rail` variant is docked, not modal, so none of them apply to it.

Under the `surface: "lit"` treatment both variants get a band of `accent` light behind the header, short enough that a selected row lower down keeps its contrast. `useLitSurface("panel")` gives an app's own side panel the same band.
