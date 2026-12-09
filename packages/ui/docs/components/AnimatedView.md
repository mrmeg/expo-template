---
components: [AnimatedView]
use-for: "Entrance and visibility animation"
instead-of: "Hand-rolled one-off Animated wrappers"
---

# AnimatedView

A screen is static by default. Use `AnimatedView` for the one moment per screen that earns an entrance, such as a result arriving or a first-run reveal. Motion on every row or section, or a staggered list, delays content and reads as decoration. `delay` orders the pieces of that one reveal.

A view that was server-rendered or present during hydration starts at its final state, so server markup never ships hidden. Views that mount later, and every native view, animate in; nothing animates under reduce motion.
