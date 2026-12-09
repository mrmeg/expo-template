---
components: [Label]
use-for: "Accessible form labels"
instead-of: "Plain styled text labels"
---

# Label

`TextInput`'s own `label` prop covers most fields. A standalone `Label` takes two different ids: `nativeID` is its own, `htmlFor` is the input's (`<Label nativeID="email-label" htmlFor="email-input">` with `<TextInput nativeID="email-input" />`). One id on both duplicates it on web and links nothing.
