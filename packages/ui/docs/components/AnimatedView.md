---
components: [AnimatedView]
use-for: "Entrance and visibility animation"
instead-of: "Hand-rolled one-off Animated wrappers"
---

# AnimatedView

Keep simple reveal effects in this wrapper. A screen is static by default: use `AnimatedView` for the one moment per screen that earns an entrance (a result arriving, a first-run reveal), never per row or per section, and never to stagger a list. `delay` orders the pieces of one reveal.

`AnimatedView` runs an entrance with core `Animated` through
`useStaggeredEntrance` (from `hooks`): `type` is `fade` (default),
`fadeSlideUp`, `fadeSlideDown` or `scale`, over `enterDuration` (200 ms) after
`delay`. A view that was server-rendered or present during hydration starts and
stays at its final state, so server markup never ships hidden and nothing
animates while the page hydrates; views that mount after hydration, and every
native view, animate in. Nothing animates under reduce motion. A
`pointerEvents` prop is folded into `style`, since react-native-web deprecates
the prop.
