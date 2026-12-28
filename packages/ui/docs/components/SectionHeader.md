---
components: [SectionHeader]
use-for: "The title of a section"
instead-of: "Stacked ad hoc heading text"
---

# SectionHeader

The title of a section. The plain title is the normal use. Pass a `description` only when it says something the title and the content do not, such as a rule or a deadline; a gray sentence under every heading is filler ("Your recent activity" over a list of recent activity). It is leading-aligned by default; `align="center"` is for a single-message screen, not for every section.

There is no label slot above the title. A small label above a heading (a kicker) repeats or decorates the title, and it is the first thing that makes a screen read as generated. Put a small label on the data it names instead: `StatCard`'s `label`, `ItemGroup`'s `title`, or a form `Label`.

A header takes no line above or below it. Space separates sections; a line belongs only between the rows of one list, where `ItemGroup` draws it.

## Minimal Examples

```tsx
import { SectionHeader } from "@mrmeg/expo-ui/components";

<SectionHeader title="Due this week" />
```
