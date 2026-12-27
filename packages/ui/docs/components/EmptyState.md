---
components: [EmptyState]
use-for: "No-data or recoverable error regions"
instead-of: "One-off empty placeholders"
---

# EmptyState

- In place of a list, pass `align="leading"`: the words start on the 16 pt gutter, where the rows would. In a container that already has that inset, pass `style={{ paddingHorizontal: 0 }}`. The default is `center`, which is for a screen with nothing else on it.
- Add an icon only when it tells the states apart (a failed load reads differently from no results). `tile` sets it on a muted square, for a state that needs a stronger focal point.
- `bordered` draws a dashed empty-slot frame for a page's content region. Inside a `Card` or `ItemGroup` it is a box in a box.
- Copy: a sentence-case title with no period, and a description that says what will be here, in the app's words ("A tool you borrow shows here with the day it is due back"), not "Nothing to see yet".

```tsx
import { EmptyState } from "@mrmeg/expo-ui/components";

<EmptyState
  align="leading"
  title="No loans yet"
  description="A tool you borrow shows here with the day it is due back."
  actionLabel="Browse tools"
  onAction={openTools}
/>
```
