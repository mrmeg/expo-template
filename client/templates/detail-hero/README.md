# Detail / Hero template

Detail view: a hero, plain facts, sections, and one action. The demo describes the template library itself, with counts read from the registries.

## Files

- `Screen.tsx` — the reusable, props-driven component (`DetailHeroScreen`). Copy this into your app.
- `demo.tsx` — a worked example with sample data; this is what the route renders.
- `meta.ts` — registry metadata that drives the Explore grid.

## Use it

```tsx
import { DetailHeroScreen } from "@/client/templates/detail-hero/Screen";
```

On iOS and Android the hero moves slower than the page and fades. On web the browser scrolls the page, so the hero scrolls away with it and a title bar sticks to the top.

Route: `/(main)/(demos)/detail-hero`
