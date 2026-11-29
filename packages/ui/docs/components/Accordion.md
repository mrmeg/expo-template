---
components: [Accordion, AccordionContent, AccordionItem, AccordionTrigger]
use-for: "Multi-section disclosure"
instead-of: "Custom FAQ/settings expanders"
---

# Accordion

Use the compound parts instead of custom expanders.

`AccordionContent` animates its height open and closed over `durations.normal`
with `ease-in-out` (a CSS transition on web, Reanimated shared values on the UI
thread on native), and an item closing as another opens keeps the total height
level. Closed content unmounts once the close has run; pass `forceMount` to keep
it mounted while closed, clipped to height 0 and `aria-hidden`. An item open on
the first render does not animate, and server markup has it at full height. The
first open of an item can join the curve with a step of a few px while its
content is measured. Under reduce motion it opens and closes at once. A `style`
on `AccordionContent` applies to the content view inside the clip.

On native the content is measured out of flow, so it does not contribute to
the accordion's width: give `Accordion` its width from its parent (stretch)
rather than letting it shrink-wrap.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).
