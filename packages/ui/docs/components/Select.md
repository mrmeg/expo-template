---
components: [Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectGroup, SelectLabel, SelectSeparator]
use-for: "Option menus"
instead-of: "Custom dropdowns"
---

# Select

- On web it closes without an exit animation, because Radix Select cannot keep closed content mounted. On native, Android back, accessibility escape and a trigger ref's `close()` also close it at once.
- A `Dialog` cannot open from inside its content on iOS; see [Dialog](Dialog.md).
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).
