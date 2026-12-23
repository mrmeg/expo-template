---
components: [Slider]
use-for: "Numeric value selection (`@expo/ui`)"
instead-of: "Custom pan gesture track"
---

# Slider

The platform's own control through `@expo/ui`. A media seek bar is `MediaScrubber`, because `Slider` reports no drag start or end.

Give every slider an `accessibilityLabel` ("Volume"). It names the control itself; a text label beside it, or a label on a `View` around it, is not read with it. `accessibilityHint` is read on iOS only. Both need `@expo/ui` 58.0.19 or later: on SDK 56 and 57, Expo's slider takes no label on iOS and web, and the prop does nothing there.

On Android, Material draws a dot per step. The kit shows them on a slider with ten stops or fewer between its ends (`step={25}` over 0 to 100) and hides them on a finer one, where they would run together.
