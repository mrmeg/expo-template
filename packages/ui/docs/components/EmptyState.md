---
components: [EmptyState]
use-for: "No-data or recoverable error regions"
instead-of: "One-off empty placeholders"
---

# EmptyState

Props: `icon`, `iconSize`, `tile`, `title`, `description`, `actionLabel`, `onAction`, `actionPreset`, `bordered`.

- **The icon is a bare glyph.** Add one only when it adds information (a failed load reads differently from no results). `tile` puts it on the muted rounded square, for a state that needs a stronger focal point.
- **`bordered`** draws the dashed "empty slot" frame. Use it where the state is a page's content region, never inside a `Card` or `ItemGroup` (a box in a box).
- Copy: a sentence-case title with no period, and a description that says what happens next.

## Minimal Examples

```tsx
import { EmptyState, Progress, SkeletonCard } from "@mrmeg/expo-ui/components";

{isLoading ? <SkeletonCard /> : null}
<Progress value={65} variant="accent" />
<EmptyState icon="inbox" title="No messages" description="New messages will appear here." />
```
