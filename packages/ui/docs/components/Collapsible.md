---
components: [Collapsible, CollapsibleContent, CollapsibleTrigger]
use-for: "One-off disclosure"
instead-of: "Local animated height wrappers"
---

# Collapsible

- On native the content is measured out of flow and adds nothing to the collapsible's width, so give `Collapsible` its width from the parent (stretch) rather than letting it shrink-wrap.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- `CollapsibleContent` throws outside this package's `Collapsible`, including another library's.
- On web the trigger's `aria-controls` names the content's `id` once the content is in the document: after hydration and whenever it opens later, never in server-rendered HTML, and never while there is no content to name. An `aria-controls` you pass to `CollapsibleTrigger` or an `id` you pass to `CollapsibleContent` wins, and the trigger then names the id you gave. It can be server-rendered as it is.
