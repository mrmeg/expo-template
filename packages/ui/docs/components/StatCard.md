---
components: [StatCard]
use-for: "Metric tile in a collection (a scrolling KPI rail) or one tappable metric"
instead-of: "Hand-rolled dashboard tiles"
---

# StatCard

Props: `label`, `value`, `unit`, `change` (`{ value, direction }`), `icon`, `onPress`. A Card, so the same rule applies.

- `change` only for a real, measured comparison; never invent a delta to fill the tile. Without one, a tile is just a label and a value.
- `icon` only when it encodes a category (a currency, a channel). Not decoration on every tile.
- The label follows the `eyebrow` treatment: sentence case by default, uppercase under `eyebrow: "uppercase"`.
- When `unit` is set, it sits on the value's baseline with a word space (`spacing.sm`) and wraps cleanly below the value on narrow cards.

## Minimal Examples

```tsx
import { StatCard } from "@mrmeg/expo-ui/components";

<StatCard label="Open orders" value="14" unit="to ship" onPress={openOrders} />
```
