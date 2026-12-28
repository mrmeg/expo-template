---
components: [Popover, PopoverTrigger, PopoverContent, PopoverHeader, PopoverBody, PopoverFooter]
use-for: "Anchored contextual content"
instead-of: "Custom anchored views"
---

# Popover

- On iOS and Android, `side` is a preference: when the content does not fit and the other side has more room, it opens there. Either way its height is capped to the room and the children scroll. Content with its own `FlatList` takes `scrollable={false}`, since a `FlatList` inside a vertical `ScrollView` warns; it then stays on `side`. `insets` default to the safe area, and a `style` merges over the themed surface instead of replacing it.
- On web Radix flips and caps it but gets no collision padding, so a card wider than the room beside its trigger can sit flush against the viewport edge. It takes focus as it opens unless the user is typing in a field inside its trigger (Tab then moves into the popover); for a field outside the trigger, call `event.preventDefault()` in `onOpenAutoFocus`.
- A `PopoverTrigger` ref (`PopoverTriggerRef`) has `open()` and `close()`.
- A tap away and a trigger press close it with an exit animation. Android back, accessibility escape and a trigger ref's `close()` close it at once, because they go through the primitive, which clears the position the native portal needs.
- `@expo/ui` controls inside it render empty on iOS, and a `Dialog` cannot open from inside it; see [Dialog](Dialog.md).
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).
