---
components: [Slider]
use-for: "Numeric value selection (`@expo/ui`)"
instead-of: "Custom pan gesture track"
---

# Slider

The platform's own control through `@expo/ui`. A media seek bar is `MediaScrubber`, because `Slider` reports no drag start or end.

On Android, Material draws a dot per step. The kit shows them on a slider with ten stops or fewer between its ends (`step={25}` over 0 to 100) and hides them on a finer one, where they would run together.
