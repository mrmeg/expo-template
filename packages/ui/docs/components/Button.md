---
components: [Button, ButtonText, ButtonIcon]
use-for: "Commands and CTAs"
instead-of: "Pressable plus custom text styling"
---

# Button

- Emphasis is `preset`, not `variant`: `default` is the neutral primary action, `secondary` a neutral secondary surface, `outline` lower emphasis, `ghost` compact toolbars, `link` text-like commands, `destructive` dangerous actions. Nested `StyledText` inherits the button's `size`, so use `size="sm"` for popover, tooltip and toolbar triggers.
- `disabled` removes the press entirely, including from the web tab order. When a press should still explain why it cannot proceed, use `aria-disabled` (or `accessibilityState={{ disabled: true }}`): the button is announced and dimmed as disabled but stays focusable and pressable. An opacity style of your own announces nothing.
- A loading button is disabled and keeps its resting width, and its spinner is drawn in the label's color. Give a `disabledStyle` fill its ink with `disabledTextStyle={{ color }}` and both follow it, a composed (`Button.Text`) button's spinner included.
- Short buttons reach 44 pt (48 dp on Android) through vertical-only `hitSlop` on native, so neighbors in a row never overlap sideways, and through a transparent hit extender inside the drawn box on web; a `hitSlop` you pass replaces both. Under the New Architecture (Fabric), touches outside a parent's bounds never reach its children, so in a row shorter than 44 pt the slop is clipped and the button is hard to hit. Either pass `minTouchTarget`, which reserves a real 44 pt box with the drawn button centered in it and turns off the default slop and extender so they do not stack (`asChild` popovers and menus then anchor to that box), or give the row `minHeight: spacing.touchTarget`, which keeps the slop inside the row and anchors to the drawn edge.
- A button is as wide as its content and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `fullWidth` to stretch it, or `style={{ alignSelf }}` to place it whatever the parent says.
- A button whose `style` is measured against its parent (`flex`, `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width, height or margin, or `position: "absolute"`) does not follow the parent's `alignItems`; it sits at the start unless you also pass `alignSelf`. `style` lands on the drawn surface, so `flex: 1` does not share a row between two buttons: each stays as wide as its label. For equal halves, put each `fullWidth` button in a `View` with `flex: 1`.
