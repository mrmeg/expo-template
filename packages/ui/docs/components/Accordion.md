---
components: [Accordion, AccordionContent, AccordionItem, AccordionTrigger]
use-for: "Multi-section disclosure"
instead-of: "Custom FAQ/settings expanders"
---

# Accordion

- On native the content is measured out of flow and adds nothing to the accordion's width, so give `Accordion` its width from the parent (stretch); left to shrink-wrap, it collapses to its triggers.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- On web each trigger and its panel carry one pair of ids (`id` and `aria-controls` on the trigger while its item is open, `id` and `aria-labelledby` on the panel), the same in server-rendered HTML, after hydration and when another item opens. It can be server-rendered as it is. React still logs a `useId` attribute mismatch in development for the hidden button the web primitive renders beside each trigger; wrap the accordion in [`Hydrated`](Hydrated.md) to silence it where the content need not be in the server HTML.
