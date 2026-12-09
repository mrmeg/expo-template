# Feature grid block

Icon + title + copy features in a responsive grid: 1 column on phones, 2 on
mid-width, 3 on wide viewports. Each feature sits flat on the container's
gutter, separated by whitespace rather than boxed in a card.

## Files

- `Block.tsx` — the reusable, props-driven component (`FeatureGridBlock`). Copy this into your app.
- `meta.ts` — registry metadata (label, category, recipe) that drives the blocks gallery.

## Use it

```tsx
import { FeatureGridBlock } from "@/client/blocks/feature-grid/Block";

<FeatureGridBlock
  items={[
    { icon: "droplet", title: "Themed", description: "Reads the active theme." },
    { icon: "droplet", title: "Themed", description: "Reads the active theme." },
  ]}
/>
```

`items` defaults to a six-feature sample set so `<FeatureGridBlock />` previews without configuration. `icon` is a Lucide icon name (`IconName`) from `@mrmeg/expo-ui/components/Icon`.

Column count comes from `useDimensions()` (seeded for the export-time prerender), not raw `useWindowDimensions()`, so the exported HTML shell and the client's first render agree — see "Enable Server Output" in `docs/server-guide.md`.
