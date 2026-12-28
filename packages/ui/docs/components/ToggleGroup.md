---
components: [ToggleGroup, ToggleGroupIcon, ToggleGroupItem]
use-for: "Single or multi toggle groups"
instead-of: "Custom segmented controls"
---

# ToggleGroup

- Give an item's label as `StyledText`, never a bare string: a bare string is not inside a text component on native, and it would not take the selected text color.
- `variant="chip"` is a wrapping row of separate chips with the look's control radius (the `button` shape slot), for filters.
- A selected `chip` or `outline` item's label is the theme color that reads better on `primary`, or black or white when neither reaches 4.5:1.
- `count` draws a number after the label in tabular figures, so a changing count does not shift the label.

```tsx
<ToggleGroup type="multiple" variant="chip" value={filters} onValueChange={setFilters}>
  <ToggleGroupItem value="ready" count={3}><StyledText>Ready</StyledText></ToggleGroupItem>
  <ToggleGroupItem value="waiting" count={12}><StyledText>Waiting</StyledText></ToggleGroupItem>
</ToggleGroup>
```
