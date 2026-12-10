---
components: [Accordion, AccordionContent, AccordionItem, AccordionTrigger]
use-for: "Multi-section disclosure"
instead-of: "Custom FAQ/settings expanders"
---

# Accordion

- On native the content is measured out of flow and adds nothing to the accordion's width, so give `Accordion` its width from the parent (stretch); left to shrink-wrap, it collapses to its triggers.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).
