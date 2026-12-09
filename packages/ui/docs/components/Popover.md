---
components: [Popover, PopoverTrigger, PopoverContent, PopoverHeader, PopoverBody, PopoverFooter]
use-for: "Anchored contextual content"
instead-of: "Custom anchored views"
---

# Popover

- On iOS and Android, `side` is a preference: when the content does not fit and the other side has more room, it opens there. Either way its height is capped to the room and the children scroll. Content with its own `FlatList` takes `scrollable={false}`, since a `FlatList` inside a vertical `ScrollView` warns; it then stays on `side`.
- A tap away and a trigger press close it with an exit animation. Android back, accessibility escape and a trigger ref's `close()` close it at once, because they go through the primitive, which clears the position the native portal needs.
- `@expo/ui` controls inside it render empty on iOS, and a `Dialog` cannot open from inside it; see [Dialog](Dialog.md).
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).
