---
components: [StatusBar]
use-for: "Theme-aware native status bar"
instead-of: "Per-screen status-bar duplication"
---

# StatusBar

Usually mounted through `UIProvider`.

A screen whose top sits on a fixed color (a photo, a brand block) passes
`barStyle` and mounts it only while that surface is under the status bar:

```tsx
{!pastHero && <StatusBar barStyle="light-content" />}
```

The theme's ink returns when it unmounts.
