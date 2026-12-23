---
components: [Select, SelectTrigger, SelectValue, SelectContent, SelectItem, SelectGroup, SelectLabel, SelectSeparator]
use-for: "Option menus"
instead-of: "Custom dropdowns"
---

# Select

- Name the field with `accessibilityLabel` on `SelectTrigger`, for example `accessibilityLabel="Language"`. A screen reader then reads the name and the chosen value, and on web says it is a combobox. Without a label it reads only the value, on web as a button, and the kit warns in development. Leave the value out of the label.
- `disabled` works on `Select` and on `SelectTrigger`.
- On web it closes without an exit animation, because Radix Select cannot keep closed content mounted. On native, Android back, accessibility escape and a trigger ref's `close()` also close it at once.
- A `Dialog` cannot open from inside its content on iOS; see [Dialog](Dialog.md).
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).
