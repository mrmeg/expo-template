---
components: [Button, ButtonText, ButtonIcon]
use-for: "Commands and CTAs"
instead-of: "Pressable plus custom text styling"
---

# Button

- `disabled` blocks the press (no `onPress`, no scale/haptic, out of the web tab order). To keep a button focusable and pressable while announced and dimmed as disabled — so the press can explain why — use `aria-disabled` (or `accessibilityState={{ disabled: true }}`), never a hand-rolled opacity style.

- The default radius is 8 (`spacing.radiusSm`, retuned through `setShape({ button })`). The `link` preset's text is the `link` color token, not `accent`, and the `default` preset's shadow is the hairline `subtle` (none in dark).

- Use `Button size="sm"` for compact popover, tooltip, and toolbar triggers; nested `StyledText` inherits the Button size.

- Native touch targets in tight rows: by default `Button` reaches 44 pt vertically via vertical-only `hitSlop` on native (`left: 0, right: 0`, so neighbours in an 8 pt row never overlap sideways) and a transparent vertical hit extender on web. Under React Native's New Architecture (Fabric), touches outside a parent's bounds never reach descendants, so `hitSlop` is clipped whenever a 28, 32, or 40 pt button sits in a row shorter than 44 pt. Two ways out: pass `minTouchTarget` (default `false`) to reserve a real 44 pt of height on the root `Pressable` (and 44 pt of width for icon-only buttons) with the drawn surface centred inside and no negative margins — suppressing default `hitSlop` and the web hit extender so they do not stack, while `asChild` popovers/menus anchor to the 44 pt root box — or give the enclosing row `minHeight: spacing.touchTarget` (44 pt) so `hitSlop` stays inside the row and `asChild` triggers keep anchoring to the drawn surface edge.
