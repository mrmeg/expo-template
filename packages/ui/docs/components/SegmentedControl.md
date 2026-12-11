---
components: [SegmentedControl]
use-for: "Native segmented picker (`@expo/ui`)"
instead-of: "Custom segmented views"
---

# SegmentedControl

- `md` (default) is the native control on iOS and Android, about 32 pt on iOS, and a kit-drawn 32 pt control on web. `size="lg"` is kit-drawn at `spacing.touchTarget` (44 pt; 48 dp on Android) on every platform, for a screen that needs a full touch target; `appearance` is ignored on drawn controls.
- The drawn control (web, and `lg`) marks the selection with a raised segment on a muted track. The `segmentedSelection: "accent"` treatment (`useThemeStore.getState().setTreatments`) gives it an accent fill instead; it does not reach the native `md` control.
- iOS leaves the native control untinted on purpose: UIKit pairs its own pill and label colors in light and dark, and a tint breaks that pairing.
- A `value` (or `defaultValue`) not in `values` selects no segment.
