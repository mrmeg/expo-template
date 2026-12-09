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

- Android 12+ can blur only a target view: the `GlassBackdrop` of the enclosing `GlassScene`, which is why the scene exists. A `Glass` inside its own backdrop (a chip on a photo in the scroll) draws solid there.
- Glass often draws without blur: Android 11 and older, Reduce Transparency, `blur={false}`, and an app without the optional peers `expo-blur` and `expo-glass-effect` (they load only when a `Glass` draws, so imports work without them). It then uses a more opaque tint with the same edge and shadow. Design text for that solid fill first, so it reads either way.
- `variant="control"` is Liquid Glass on iOS 26 (`interactive` reacts to touch) and the regular material elsewhere.
- `AmbientGlow` paints soft radial glows that floating glass picks color up from. Put it only behind real media, such as a cover photo or an artwork, positioned absolutely behind that block, with theme colors or colors sampled from the media. As a screen backdrop it has nothing to color and is decoration.
