# Product page template

One page that says what the product is and shows it: a title, a sentence or two, one
action, the product itself, and the facts people ask for before they sign up.

It replaces the hero, stats and testimonials templates. There is no slot for a feature
grid, customer quotes or a row of figures. If you have a real quote or a real number,
put it in your own section, in the words it came in.

## Files

- `Screen.tsx` — the reusable, props-driven component (`ProductScreen`). Copy this into your app.
- `demo.tsx` — a worked example for a made-up public pool; this is what the route renders.
- `meta.ts` — registry metadata that drives the Explore grid.

## Use it

```tsx
import { ProductScreen } from "@/client/templates/product/Screen";

<ProductScreen
  title="Harbour Baths"
  summary="A 25-metre public pool on Quay Street. Check which lanes are free and book one for today."
  action={{ label: "Book a lane", onPress: () => {} }}
  product={<LanesToday />}
  facts={[{ label: "Price", value: "£4.80 a swim" }]}
/>
```

`product` is required: a live list, a real screen or a photo of the thing.

Route: `/(main)/(demos)/screen-product`
