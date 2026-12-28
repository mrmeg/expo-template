---
components: [Badge]
use-for: "Short status labels"
instead-of: "Custom pill `View` + `Text`"
---

# Badge

Use `variant="tinted"` with a `tone` (`success`, `warning`, `info`, `destructive`, `neutral`) for status that sits in content, such as an order's state in a row. It is a soft fill with text darkened or lightened to 4.5:1 on that fill in every look, scheme and contrast level, brand colors from `setColors` included when they are hex or `rgb()`. Keep the solid variants for the loud cases.

```tsx
<Badge variant="tinted" tone="success">Paid</Badge>
<Badge variant="tinted" tone="warning">Due soon</Badge>
```

- A badge is as wide as its content and follows its parent's `alignItems`: under `center` or `flex-end` it is centered or end-aligned, and in a default (stretch) column or row it sits at the start rather than stretching. Pass `style={{ alignSelf }}` to place it whatever the parent says. When `style` is measured against the parent (`flex`, `flexGrow`, `flexShrink`, `flexBasis`, `aspectRatio`, a percentage width, height or margin, or `position: "absolute"`), the badge is laid out as a direct child of the parent and sits at the start unless you also pass `alignSelf`.
