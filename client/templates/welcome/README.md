# Welcome template

First run: one real piece of the product, what the person gets, and the way in.

`visual` is required. Give it something the app really has (today's list, a photo of the
place, the thing it makes), not a logo or an icon: it is what tells this app's first
screen from any other's.

## Files

- `Screen.tsx` — the reusable, props-driven component (`WelcomeScreen`). Copy this into your app.
- `demo.tsx` — a worked example with sample data; this is what the route renders.
- `meta.ts` — registry metadata that drives the Explore grid.

## Use it

```tsx
import { WelcomeScreen } from "@/client/templates/welcome/Screen";

<WelcomeScreen
  visual={<LanesToday />}
  title="Swim at Harbour Baths"
  subtitle="See which lanes are free, and book one before you leave home."
  primaryAction={{ label: "Create an account", onPress: () => {} }}
/>
```

Route: `/(main)/(demos)/screen-welcome`
