# Hero template

Landing hero: centered and full-bleed layouts, with one action by default (a second only when you pass `secondaryAction`).

## Files

- `Screen.tsx` — the reusable, props-driven component (`HeroScreen`). Copy this into your app.
- `demo.tsx` — a worked example showing both layouts stacked; this is what the route renders.
- `meta.ts` — registry metadata that drives the Explore grid.

## Use it

```tsx
import { HeroScreen } from "@/client/templates/hero/Screen";

<HeroScreen
  layout="centered"
  title="A starting point for your app"
  description="Sign-in, billing and media uploads are wired up, and a library of components covers the rest of the screens."
  primaryAction={{ label: "Create an account", onPress: () => {} }}
/>
```

`layout="fullBleed"` renders an `image` (via `expo-image`) edge-to-edge with a flat scrim behind the text for readability — pass an `image` source when using it.

Route: `/(main)/(demos)/screen-hero`
