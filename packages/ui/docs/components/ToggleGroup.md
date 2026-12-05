---
components: [ToggleGroup, ToggleGroupIcon, ToggleGroupItem]
use-for: "Single or multi toggle groups"
instead-of: "Custom segmented controls"
---

# ToggleGroup

Use for segmented controls, formatting, and filter chips.

- `variant="chip"` is a row of separate chips that wraps onto more lines, `spacing.sm` apart, each with the look's control radius (the `button` shape slot, so a pill under `setShape({ button: { borderRadius: 9999 } })`). Selected chips fill with `primary`.
- `type="single"` gives radio semantics (`radiogroup` / `radio`); `type="multiple"` gives toggles (checkboxes on native). Pass `value` / `onValueChange` as for any group.
- `ToggleGroupItem` takes `count`, a number drawn after the label in tabular figures and in the label's color. Give the label as `StyledText` (an item cannot take a bare string), so it takes the selected ink too.

```tsx
<ToggleGroup type="multiple" variant="chip" value={filters} onValueChange={setFilters}>
  <ToggleGroupItem value="ready" count={3}><StyledText>Ready</StyledText></ToggleGroupItem>
  <ToggleGroupItem value="waiting" count={12}><StyledText>Waiting</StyledText></ToggleGroupItem>
</ToggleGroup>
```
