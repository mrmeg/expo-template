---
components: [Collapsible, CollapsibleContent, CollapsibleTrigger]
use-for: "One-off disclosure"
instead-of: "Local animated height wrappers"
---

# Collapsible

- On native the content is measured out of flow and adds nothing to the collapsible's width, so give `Collapsible` its width from the parent (stretch) rather than letting it shrink-wrap.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- `CollapsibleContent` throws outside this package's `Collapsible`, including another library's.
- On web the trigger's `aria-controls` names the content's `id` while it is open, the same in server-rendered HTML, after hydration and when it opens later, so it can be server-rendered as it is.
