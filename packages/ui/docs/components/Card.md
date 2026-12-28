---
components: [Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription]
use-for: "One item in a collection (feed entry, grid tile, carousel slide) or a single tappable object"
instead-of: "Hand-rolled bordered tiles; never a box around a section, form, or row group"
---

# Card

Not a layout box. It takes `testID` and the accessibility props, pressable or not. Around a section, a form or a row group, and nested in another card, it spends the screen's width on borders and insets; see Screen layout in `LLM_USAGE.md`.

The `surface: "lit"` treatment (`useThemeStore.getState().setTreatments`) lights the `default` variant with a soft `accent` wash from its top, plus a 1px top highlight in dark. An app's own tile matches it with `useLitSurface("card")` from `hooks`; never put an `AmbientGlow` behind a card.

`CardHeader` pads its top and sides by `spacing.cardPadding` and its bottom by `spacing.xs`. A `padding`, `paddingVertical` or `paddingHorizontal` in its `style` sets the top and sides it covers. Set the gap under the header with `paddingBottom`: a `padding` or `paddingVertical` leaves it at `spacing.xs` on iOS and Android, and on web when the style comes from `StyleSheet.create`, but sets it too on web when the style is a plain object, because that becomes the element's `style` attribute.
