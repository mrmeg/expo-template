---
components: [Accordion, AccordionContent, AccordionItem, AccordionTrigger]
use-for: "Multi-section disclosure"
instead-of: "Custom FAQ/settings expanders"
---

# Accordion

- On native the content is measured out of flow and adds nothing to the accordion's width, so give `Accordion` its width from the parent (stretch); left to shrink-wrap, it collapses to its triggers.
- Closed content unmounts once the close has run, which drops its state. Pass `forceMount` to keep it mounted, clipped and hidden from assistive tech.
- On web each trigger and its panel carry one pair of ids in server-rendered HTML, after hydration and when another item opens: an `id` on each, and `aria-labelledby` on the panel naming its trigger. The trigger's `aria-controls` is written once its panel is in the document, so server-rendered HTML has none and it never names an element that is not there. An `id`, `aria-controls` or `aria-labelledby` you pass to `AccordionTrigger` or `AccordionContent` wins, and the other half's link names the id you gave. It can be server-rendered as it is. React still logs a `useId` attribute mismatch in development for the hidden button the web primitive renders beside each trigger; wrap the accordion in [`Hydrated`](Hydrated.md) to silence it where the content need not be in the server HTML.
