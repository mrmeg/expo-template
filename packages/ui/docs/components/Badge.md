---
components: [Badge]
use-for: "Short status labels"
instead-of: "Custom pill `View` + `Text`"
---

# Badge

Use `variant="tinted"` with a `tone` for status that sits in content, such as an order's state in a row. It is a soft fill with text darkened or lightened to 4.5:1 on that fill in every look, scheme and contrast level, brand colors from `setColors` included when they are hex or `rgb()`. Keep the solid variants for the loud cases.

```tsx
<Badge variant="tinted" tone="success">Paid</Badge>
<Badge variant="tinted" tone="warning">Due soon</Badge>
```
