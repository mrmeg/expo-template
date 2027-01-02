---
components: [Drawer, DrawerTrigger, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerClose, DrawerToggleCollapse]
use-for: "Side panels and drawer navigation"
instead-of: "Custom sliding panels"
---

# Drawer

`Drawer.Content` owns the safe-area padding at the top and bottom; padding the children for it too doubles the gap.

`Drawer.Header` takes `icon`, `title` (a string gets the kit's type) and `action` slots for a compact app-brand row; `Drawer.ToggleCollapse` in `action` is the rail's trailing control:

```tsx
<Drawer.Header
  icon={<Image source={appLogo} alt="" style={{ width: 24, height: 24 }} />}
  title={appName}
  action={<Drawer.ToggleCollapse><Icon name="panel-left" decorative /></Drawer.ToggleCollapse>}
/>
```

An open overlay drawer closes on the backdrop, a swipe, Android Back and (on web) Escape, each through `onOpenChange(false)`. A modal opened over it (a `BottomSheet`, a `MediaViewer`, a React Native `Modal` or another drawer) takes Escape first. On web, opening an overlay drawer moves keyboard focus inside the panel, traps `Tab` and `Shift+Tab` inside it, hides the page behind it from screen readers (`aria-hidden="true"`), and restores focus to the element that opened it on close if it is still on the page. The `rail` variant is docked, not modal, so none of these apply to it.

On iOS and Android an open overlay drawer takes the screen reader's focus, and the page behind it is out of its reach. On close the focus goes back to `Drawer.Trigger`. A drawer opened by `open` alone has no trigger, so the system chooses where the focus lands: use `Drawer.Trigger` where a button opens it, or pass that button's ref as `returnFocusRef` on `Drawer`.

`Drawer.Close` and `Drawer.ToggleCollapse` default their accessible names through `configureExpoUiI18n` (`drawer.close`, `drawer.collapseSidebar`, `drawer.expandSidebar`), and the backdrop uses `drawer.closeDrawer`; pass `accessibilityLabel` to override a control's name, and `backdropLabel` to `Drawer.Content` for the backdrop's.

Under the `surface: "lit"` treatment both variants get a band of `accent` light behind the header, short enough that a selected row lower down keeps its contrast. `useLitSurface("panel")` gives an app's own side panel the same band.
