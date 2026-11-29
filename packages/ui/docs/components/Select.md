---
components: [Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectGroup, SelectLabel, SelectSeparator]
use-for: "Option menus"
instead-of: "Custom dropdowns"
---

# Select

`SelectContent` requires root `UIProvider` portal host; `label` drives default item text.

`SelectContent` fades in and the card scales from 0.98 (`durations.normal`,
`easings.enter`). On native it also fades out (`durations.fast`,
`easings.exit`), staying mounted until the fade has ended and taking no touches
while it closes; on web it closes at once, because Radix Select cannot keep
closed content mounted. Under reduce motion both are immediate. On native the
kit closes item and overlay presses through `onOpenChange`, so the exit
animates; Android back, accessibility escape and a trigger ref's `close()` go
through the primitive, which clears the trigger position, and close at once. A
caller's `asChild` on `SelectContent` makes its own child the card, which then
does not scale.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).
