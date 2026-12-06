---
components: [Card, CardHeader, CardContent, CardFooter, CardTitle, CardDescription]
use-for: "One item in a collection (feed entry, grid tile, carousel slide) or a single tappable object"
instead-of: "Hand-rolled bordered tiles; never a box around a section, form, or row group"
---

# Card

Not a layout box: never around a section, form, or row group; never nested. Parts pad `spacing.cardPadding`.

`testID` and the accessibility props (`accessibilityLabel`, `accessibilityHint`, `accessibilityRole`, `accessibilityState`, `aria-*`, `accessible`) land on the card's root, so a test or screen reader finds the card without a wrapping `View`. With `onPress` the role defaults to `button` and `disabled` is merged into `accessibilityState`.
