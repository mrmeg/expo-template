---
components: [Glass]
use-for: "Chrome floating over content: back button, chip, buy bar"
instead-of: "Panels around content"
---

# Glass

`Glass`, `GlassScene`, `GlassBackdrop` and `AmbientGlow` from `@mrmeg/expo-ui/components/Glass`. Glass is for what floats over the page; content stays flat on the ground.

```tsx
import { Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";

<GlassScene style={{ flex: 1 }}>
  <GlassBackdrop style={{ flex: 1 }}>
    <ScrollView>{/* photos, titles, rows */}</ScrollView>
  </GlassBackdrop>
  <Glass variant="control" interactive style={{ position: "absolute", top, left: spacing.screenPadding, width: 44, height: 44 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Icon name="chevron-left" decorative />
    </Pressable>
  </Glass>
</GlassScene>
```

The back button is a `Pressable` inside `Glass`, not an `IconButton`, which would draw its own fill over the glass.

- Content goes straight inside `Glass`, with no wrapper needed: on web the tint and the edge sit behind whatever it holds, an `Icon` included (before 0.48.0 a bare `Icon` was painted under the tint there).
- Android 12+ can blur only a target view: the `GlassBackdrop` of the enclosing `GlassScene`, which is why the scene exists. A `Glass` inside its own backdrop (a chip on a photo in the scroll) draws solid there.
- Glass often draws without blur: Android 11 and older, Reduce Transparency, `blur={false}`, and an app without the optional peers `expo-blur` and `expo-glass-effect` (they load only when a `Glass` draws, so imports work without them). It then uses a more opaque tint with the same edge and shadow. Design text for that solid fill first, so it reads either way.
- `variant="control"` is Liquid Glass on iOS 26 (`interactive` reacts to touch) and the regular material elsewhere.
- `AmbientGlow` paints soft radial glows that floating glass picks color up from. Two uses fit: behind real media (a cover photo, an artwork), and behind each screen's top under a glass-chrome look such as `lumenLook`, where the glass bars float over it. Position it absolutely behind that content, with theme colors or colors sampled from the media. On a solid-chrome screen with no media behind it, it has nothing to color and is decoration. A card or drawer that should catch light takes the `surface: "lit"` treatment (`useLitSurface`), not a glow behind it.
