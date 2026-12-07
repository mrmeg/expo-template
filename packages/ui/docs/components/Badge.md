---
components: [Badge]
use-for: "Short status labels"
instead-of: "Custom pill `View` + `Text`"
---

# Badge

Prefer over custom pill views.

- `variant="tinted"` with a `tone` (`success`, `warning`, `info`, `destructive`, `neutral`, the default) is a soft fill of the tone over the background with text in the tone, darkened or lightened until it reads at 4.5:1 or better on that fill, in every look, scheme and contrast level (brand colors from `setColors` included, given as hex or `rgb()`; another format falls back to the `secondary` colors). Use it for status that sits in content, such as an order's state in a row; the solid variants stay for the loud cases.
- `testID` lands on the badge's root.

```tsx
<Badge variant="tinted" tone="success">Paid</Badge>
<Badge variant="tinted" tone="warning">Due soon</Badge>
```
