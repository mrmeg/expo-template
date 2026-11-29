---
components: [Tooltip, TooltipTrigger, TooltipContent, TooltipBody]
use-for: "Short hover/focus help"
instead-of: "Persistent helper text or custom hover cards"
---

# Tooltip

Requires root `UIProvider` portal host.

`TooltipContent` fades only: in over `durations.fast` with `easings.enter`, out
over `durations.instant` with `easings.exit`, and at once under reduce motion.
It stays mounted until the fade has ended and takes no touches while it closes.
On native a trigger press closes it with the fade; a tap away, Android back,
accessibility escape and a trigger ref's `close()` close it at once, because
the primitive clears the trigger position its native portal needs.
