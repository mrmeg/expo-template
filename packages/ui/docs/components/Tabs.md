---
components: [Tabs, TabsList, TabsTrigger, TabsTriggerText, TabsContent]
use-for: "In-page tabbed views"
instead-of: "Custom segmented/tab controls"
---

# Tabs

On web each trigger and the selected tab's panel carry one pair of ids (`aria-controls` on the selected trigger, `aria-labelledby` on its panel), the same in server-rendered HTML, after hydration and when another tab is selected, so it can be server-rendered as it is. Only the selected tab's panel is in the document.
