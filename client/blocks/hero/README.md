# Hero block

Marketing hero section: headline, copy, and one action, centered. A second action renders only when you pass one.

## Files

- `Block.tsx` — the reusable, props-driven component (`HeroBlock`). Copy this into your app.
- `meta.ts` — registry metadata (label, category, recipe) that drives the blocks gallery.

## Use it

```tsx
import { HeroBlock } from "@/client/blocks/hero/Block";

<HeroBlock
  title="A starting point for your app"
  description="Sign-in, billing and media uploads are wired up."
  primaryAction={{ label: "Create an account", onPress: () => {} }}
/>
```

Every prop has a default, so `<HeroBlock />` previews without configuration; replace the placeholder copy with your product's own words. `secondaryAction` is off by default: pass one only when the section offers two real choices. Pass `primaryAction={null}` to drop the button.

Extracted from `client/templates/hero`'s `centered` variant, minus the screen-level concerns: no `flex: 1` and no safe-area insets, because a block sizes to its content and the host screen owns scrolling and edge insets.
