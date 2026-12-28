---
components: [IconButton]
use-for: "Icon-only command"
instead-of: "`Button` with only an `Icon` child, or a raw `Pressable` + `Icon`"
---

# IconButton

`accessibilityLabel` is required. It takes `Button`'s presets and states, `shape="square"` (default) or `"circle"`, and a `spacing.touchTarget` hit area on every platform; `minTouchTarget` works as on [Button](Button.md).

Its hit area reaches past every edge, so adjacent buttons need a gap of twice the slop or their targets overlap: 16 pt for `sm`, 12 for `md`.
