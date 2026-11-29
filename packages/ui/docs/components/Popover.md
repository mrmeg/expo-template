---
components: [Popover, PopoverTrigger, PopoverContent, PopoverHeader, PopoverBody, PopoverFooter]
use-for: "Anchored contextual content"
instead-of: "Custom anchored views"
---

# Popover

Requires root `UIProvider` portal host.

`PopoverContent` treats `side` as a preference: on iOS and Android it opens on
the other side when the content does not fit and there is more room there,
caps its height to the room and scrolls the children (pass `scrollable={false}`
for content with its own `FlatList`; it then stays on `side`). `insets` default
to the safe area, and a `style` merges over the themed surface rather than
replacing it. A `PopoverTrigger` ref (`PopoverTriggerRef`) has `open()` / `close()`.

It fades in and out and the card scales from 0.98, on iOS, Android and web:
enter over `durations.normal` with `easings.enter`, exit over `durations.fast`
with `easings.exit`, and at once under reduce motion. The content stays mounted
until its fade has ended and takes no touches while it closes, so the screen
underneath does. On native the kit closes a tap away through `onOpenChange`, so
that close and a trigger press animate; Android back, accessibility escape and
the trigger ref's `close()` go through the primitive, which clears the trigger
position, and close at once. A caller's `asChild` on `PopoverContent` makes its
own child the card, which then does not scale; the fade still runs.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).
