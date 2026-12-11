---
components: [EmptyState]
use-for: "No-data or recoverable error regions"
instead-of: "One-off empty placeholders"
---

# EmptyState

- Add an icon only when it tells the states apart (a failed load reads differently from no results). `tile` sets it on a muted square, for a state that needs a stronger focal point.
- `bordered` draws a dashed empty-slot frame for a page's content region. Inside a `Card` or `ItemGroup` it is a box in a box.
- Copy: a sentence-case title with no period, and a description that says what happens next.

```tsx
import { EmptyState } from "@mrmeg/expo-ui/components";

<EmptyState icon="inbox" title="No messages" description="New messages will appear here." />
```
