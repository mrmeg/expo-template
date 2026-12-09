---
components: [Collapsible, CollapsibleContent, CollapsibleTrigger]
use-for: "One-off disclosure"
instead-of: "Local animated height wrappers"
---

# Collapsible

Use for advanced settings or helper sections.

`Collapsible` owns its open state: controlled with `open` and `onOpenChange`, or
uncontrolled from `defaultOpen`. `CollapsibleContent` must be inside the
package's `Collapsible` and throws otherwise.

`CollapsibleContent` animates its height open and closed over
`durations.normal` with `ease-in-out` (a CSS transition on web, Reanimated
shared values on the UI thread on native). Closed content unmounts once the
close has run; pass `forceMount` to keep it mounted while closed, clipped to
height 0 and `aria-hidden`. Content open on the first render does not animate,
and server markup has it at full height. An open section keeps following its
content's height when children measure a frame after mount (such as an Android
Compose `TextInput`) or grow and shrink later (such as a validation error line
appearing) without re-running the open animation. The first open can join the curve with
a step of a few px while the content is measured. Under reduce motion it opens
and closes at once. A `style` on `CollapsibleContent` applies to the content
view inside the clip.

On native the content is measured out of flow, so it does not contribute to
the collapsible's width: give `Collapsible` its width from its parent
(stretch) rather than letting it shrink-wrap.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).
