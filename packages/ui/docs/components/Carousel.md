---
components: [Carousel]
use-for: "Horizontally snapping slide row with pressable dots"
instead-of: "Snap `ScrollView` plus manual offset math"
---

# Carousel

For a small, known set of slides. It renders every child (no virtualization), so slides are in the server HTML and the first frame; use a `FlatList` for large or unbounded data. A fractional `itemWidth` (default `0.85`) is a share of the window until the first layout, so pass pixels (`> 1`) when the parent is narrower than the window and the first frame matters.
