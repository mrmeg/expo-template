---
components: [Button, ButtonText, ButtonIcon]
use-for: "Commands and CTAs"
instead-of: "Pressable plus custom text styling"
---

# Button

- `disabled` removes the press entirely, including from the web tab order. When a press should still explain why it cannot proceed, use `aria-disabled` (or `accessibilityState={{ disabled: true }}`): the button is announced and dimmed as disabled but stays focusable and pressable. An opacity style of your own announces nothing.
- Short buttons reach 44 pt through vertical `hitSlop` on native. Under the New Architecture (Fabric), touches outside a parent's bounds never reach its children, so in a row shorter than 44 pt the slop is clipped and the button is hard to hit. Either pass `minTouchTarget`, which reserves a real 44 pt box with the drawn button centered in it (`asChild` popovers and menus then anchor to that box), or give the row `minHeight: spacing.touchTarget`, which keeps the slop inside the row and anchors to the drawn edge.
- A button is as wide as its content and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `fullWidth` to stretch it, or `style={{ alignSelf }}` to place it whatever the parent says. Either one puts the `Pressable` straight into the parent's layout; otherwise it sits in a layout-only `View`.
