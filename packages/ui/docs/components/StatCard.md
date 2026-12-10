---
components: [StatCard]
use-for: "Metric tile in a collection (a scrolling KPI rail) or one tappable metric"
instead-of: "Hand-rolled dashboard tiles"
---

# StatCard

A `Card`, so the same rule applies: one tile in a collection, not a box for layout.

- `change` only for a real, measured comparison. An invented delta tells the reader something false; without one, a tile is a label and a value.
- `icon` only when it encodes a category (a currency, a channel). On every tile it is decoration.

```tsx
import { StatCard } from "@mrmeg/expo-ui/components";

<StatCard label="Open orders" value="14" unit="to ship" onPress={openOrders} />
```
