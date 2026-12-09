---
components: [SectionHeader]
use-for: "Eyebrow / title / description section intro"
instead-of: "Stacked ad hoc heading text"
---

# SectionHeader

Prefer over stacked ad hoc heading text. Introduces a section of an app screen: `title` is required, `description` and `eyebrow` are optional. It is leading-aligned by default; `align="center"` is for a single-message screen, not for every section. Add an `eyebrow` only when it carries information (a category or step), never as a reflex above every title. When present it follows the `eyebrow` treatment: sentence case by default, uppercase with the `eyebrow: "uppercase"` treatment (`useThemeStore.getState().setTreatments`). `testID` lands on the root.

## Minimal Examples

```tsx
import { SectionHeader } from "@mrmeg/expo-ui/components";

<SectionHeader title="Recent orders" description="Orders from the last 30 days." />
```
