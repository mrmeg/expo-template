---
components: [DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger]
use-for: "Menus and command lists"
instead-of: "Homemade popover menus"
---

# DropdownMenu

- Item and overlay presses close it with an exit animation. Android back, accessibility escape and a trigger ref's `close()` close it at once, because they go through the primitive, which clears the position the native portal needs. This is expected.
- On web, `DropdownMenuSubContent` renders through the primitive's own portal and appears and leaves without a transition.
- `@expo/ui` controls inside it render empty on iOS, and a `Dialog` cannot open from inside it; see [Dialog](Dialog.md).
- `variant="destructive"` on an item colours its text. `Icon` does not read that colour, so pass `color="destructive"` to an icon inside it.
- On a server-rendered web route, wrap it in [`Hydrated`](Hydrated.md).
