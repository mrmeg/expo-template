---
components: [Tooltip, TooltipTrigger, TooltipContent, TooltipBody]
use-for: "Short hover/focus help"
instead-of: "Persistent helper text or custom hover cards"
---

# Tooltip

On native a trigger press closes it with a fade, but a tap away, Android back, accessibility escape and a trigger ref's `close()` close it at once. Those go through the primitive, which clears the position its portal needs, so there is nothing left to animate. This is expected, not a bug to work around.
