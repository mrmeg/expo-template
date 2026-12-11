---
components: [Hydrated]
use-for: "Holding a Radix-backed subtree (Tabs, Accordion, Collapsible, Select, DropdownMenu, Popover) until hydration on a server-rendered web route"
instead-of: "Branching on `typeof window`"
---

# Hydrated

The Radix-backed components (`Tabs`, `Accordion`, `Collapsible`, `Select`, `DropdownMenu`, `Popover`) log a `useId` hydration mismatch on a server-rendered web route, because Expo Router hydrates `#root` while the server rendered `+html.tsx`, so the generated ids differ. Wrap that subtree, not the page, in `<Hydrated fallback={…}>` with a fallback that holds its height, so nothing shifts when it swaps. Branching on `typeof window` causes the mismatch it is meant to avoid. Content that must be in the server HTML stays outside the gate.
