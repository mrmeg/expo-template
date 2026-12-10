---
components: [SectionHeader]
use-for: "Title and description that introduce a section"
instead-of: "Stacked ad hoc heading text"
---

# SectionHeader

Introduces a section of an app screen: `title` is required, `description` is optional. It is leading-aligned by default; `align="center"` is for a single-message screen, not for every section.

There is no label slot above the title. A small label above a heading (a kicker) repeats or decorates the title, and it is the first thing that makes a screen read as generated. Put a small label on the data it names instead: `StatCard`'s `label`, `ItemGroup`'s `title`, or a form `Label`.

## Minimal Examples

```tsx
import { SectionHeader } from "@mrmeg/expo-ui/components";

<SectionHeader title="Recent orders" description="Orders from the last 30 days." />
```
