---
components: [DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger]
use-for: "Menus and command lists"
instead-of: "Homemade popover menus"
---

# DropdownMenu

Requires root `UIProvider` portal host.

`DropdownMenuContent` fades in and out and the card scales from 0.98: enter
over `durations.normal` with `easings.enter`, exit over `durations.fast` with
`easings.exit`, and at once under reduce motion. The menu stays mounted until
its fade has ended and takes no touches while it closes. On native the kit
closes item and overlay presses through `onOpenChange`, so the exit animates
(an item with `closeOnPress={false}` still keeps the menu open); Android back,
accessibility escape and a trigger ref's `close()` go through the primitive,
which clears the trigger position, and close at once. A caller's `asChild` on
`DropdownMenuContent` makes its own child the card, which then does not scale;
the fade still runs.

`DropdownMenuSubContent` renders inline on native and fades and scales the same
way. On web it renders through the primitive's own portal and appears and
leaves without a transition.

On a server-rendered web route it logs a `useId` hydration mismatch: see [Hydrated](Hydrated.md).
