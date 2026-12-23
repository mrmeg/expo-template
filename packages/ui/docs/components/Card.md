---
components: [Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription]
use-for: "One item in a collection (feed entry, grid tile, carousel slide) or a single tappable object"
instead-of: "Hand-rolled bordered tiles; never a box around a section, form, or row group"
---

# Card

Not a layout box. Around a section, a form or a row group, and nested in another card, it spends the screen's width on borders and insets; see Screen layout in `LLM_USAGE.md`.

The `surface: "lit"` treatment (`useThemeStore.getState().setTreatments`) lights the `default` variant with a soft `accent` wash from its top, plus a 1px top highlight in dark. An app's own tile matches it with `useLitSurface("card")` from `hooks`; never put an `AmbientGlow` behind a card.

`CardHeader` pads its top and sides by `spacing.cardPadding` and its bottom by `spacing.xs`, each edge written once. A `padding`, `paddingVertical` or `paddingHorizontal` in its `style` sets the top and sides it covers; the gap under the header changes only with `paddingBottom`.
