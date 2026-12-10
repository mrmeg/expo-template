# Feature grid block

Title and copy pairs, read like a list: one column on phones, two from
mid-width up. Each feature sits flat on the container's gutter, separated by
whitespace rather than boxed in a card. An icon is optional and sits beside
the title, never above it as a tile.

## Files

- `Block.tsx` — the reusable, props-driven component (`FeatureGridBlock`). Copy this into your app.
- `meta.ts` — registry metadata (label, category, recipe) that drives the blocks gallery.

## Use it

```tsx
import { FeatureGridBlock } from "@/client/blocks/feature-grid/Block";

<FeatureGridBlock
  items={[
    { title: "Works offline", description: "Edits sync when you reconnect." },
    { title: "Shared lists", description: "Invite someone and you both see changes as they happen." },
  ]}
/>
```

`items` defaults to a four-feature sample set so `<FeatureGridBlock />` previews without configuration. `icon` is optional, a Lucide icon name (`IconName`) from `@mrmeg/expo-ui/components/Icon`: give one only when it carries meaning the title doesn't.

Column count comes from `useDimensions()` (seeded for the export-time prerender), not raw `useWindowDimensions()`, so the exported HTML shell and the client's first render agree — see "Enable Server Output" in `docs/server-guide.md`.
