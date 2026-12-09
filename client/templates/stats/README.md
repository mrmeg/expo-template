# Stats template

Metric grid with change indicators. `change` is optional; pass it only when you have real data.

## Files

- `Screen.tsx` — the reusable, props-driven component (`StatsScreen`). Copy this into your app.
- `demo.tsx` — a worked example with sample metrics; this is what the route renders.
- `meta.ts` — registry metadata that drives the Explore grid.

## Use it

```tsx
import { StatsScreen } from "@/client/templates/stats/Screen";

<StatsScreen
  title="Sample figures"
  stats={[
    { label: "Revenue", value: "48.2", unit: "k" },
    { label: "Active users", value: "9,842" },
  ]}
/>
```

Route: `/(main)/(demos)/screen-stats`
