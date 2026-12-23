---
components: [Tabs, TabsList, TabsTrigger, TabsTriggerText, TabsContent]
use-for: "In-page tabbed views"
instead-of: "Custom segmented/tab controls"
---

# Tabs

On web each trigger and the selected tab's panel carry one pair of ids in server-rendered HTML, after hydration and when another tab is selected: an `id` on each, and `aria-labelledby` on the panel naming its trigger. A trigger's `aria-controls` is written once its panel is in the document, so server-rendered HTML has none, and a selected tab whose `TabsContent` is not rendered yet names nothing. An `id`, `aria-controls` or `aria-labelledby` you pass to `TabsTrigger` or `TabsContent` wins, and the other half's link names the id you gave. So it can be server-rendered as it is. Only the selected tab's panel is in the document.

A `disabled` `TabsTrigger` cannot be opened. On web the arrow keys still stop on it, with the focus ring and without selecting it, so a keyboard or screen reader user can find it.
