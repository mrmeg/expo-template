---
components: [StatusBar]
use-for: "Theme-aware native status bar"
instead-of: "Per-screen status-bar duplication"
---

# StatusBar

`UIProvider` mounts one by default (its `statusBar` prop), so a screen rarely needs its own.

The exception is a screen whose top sits on a fixed color (a photo, a brand block), where the theme's ink would not read. Pass `barStyle` and mount it only while that surface is under the status bar; the theme's ink returns when it unmounts:

```tsx
{!pastHero && <StatusBar barStyle="light-content" />}
```
