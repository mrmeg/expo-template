# Testimonials template

Snap-scrolling quote cards.

## Files

- `Screen.tsx` — the reusable, props-driven component (`TestimonialsScreen`). Copy this into your app.
- `demo.tsx` — a worked example with 3 labeled sample quotes; this is what the route renders.
- `meta.ts` — registry metadata that drives the Explore grid.

## Use it

```tsx
import { TestimonialsScreen } from "@/client/templates/testimonials/Screen";

<TestimonialsScreen
  title="What customers say"
  testimonials={[
    { quote: "A short quote.", name: "Sample quote", role: "A customer" },
  ]}
/>
```

Route: `/(main)/(demos)/screen-testimonials`
