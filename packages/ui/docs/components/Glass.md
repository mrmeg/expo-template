---
components: [Glass]
use-for: "Chrome floating over content: back button, chip, buy bar"
instead-of: "Panels around content"
---

# Glass

`Glass`, `GlassScene`, `GlassBackdrop` and `AmbientGlow` (`components/Glass`; blurs on native with
the optional peers `expo-blur` and `expo-glass-effect`): a translucent material for what floats over the page. Content stays
flat on the ground; only floating chrome is glass.

```tsx
import { Glass, GlassBackdrop, GlassScene } from "@mrmeg/expo-ui/components/Glass";

<GlassScene style={{ flex: 1 }}>
  <GlassBackdrop style={{ flex: 1 }}>
    <ScrollView>
      {/* photos, titles, rows */}
    </ScrollView>
  </GlassBackdrop>
  <Glass variant="control" style={{ position: "absolute", top, left: 16, width: 44, height: 44 }}>
    <Pressable accessibilityLabel="Back" onPress={back}>…</Pressable>
  </Glass>
  <Glass material="regular" style={buyBar}>…</Glass>
</GlassScene>
```

- **Every platform draws the same four layers**: a blur of what is behind, the
  theme's `background` as a tint, a 1px edge with a light along the top, and a
  soft shadow. The values are `glassMaterials` and `glassEdges` (constants).
- **`material`**: `thin` for chips over photos, `regular` (default) for bars and
  buttons, `thick` for panels over busy content. Each has a `fill` alpha (over
  a blur) and a higher `solid` alpha (no blur).
- **Blur, per platform.** Web: CSS `backdrop-filter` (blur plus saturate).
  iOS: `expo-blur` on the ultra-thin system material. Android 12+: `expo-blur`
  blurring the `GlassBackdrop` of the enclosing `GlassScene`, which is why the
  scene exists: Android can only blur a target view, and a `Glass` inside its
  own backdrop (a chip on a photo in the scroll) draws solid there.
- **No blur, still glass.** Android 11 and older, Reduce Transparency (iOS
  setting, web `prefers-reduced-transparency`) and `blur={false}` draw the tint
  at the `solid` alpha with the same edge and shadow, and so does an app
  without `expo-blur`: the peers load only when a `Glass` draws, so every
  import works without them. Design for this first: text on glass must read
  on the solid fill too.
- **`variant="control"`** is Liquid Glass on iOS 26 (`expo-glass-effect`,
  `interactive` reacts to touch), with the app's scheme passed in. Elsewhere it
  is the regular material.
- **`radius`** defaults to a pill. `tint` swaps the tint color (a sky, a brand).
  The rules are `resolveGlassRender`, a pure function.
- **`AmbientGlow`** paints up to three soft radial glows (`backgroundImage`,
  native since React Native 0.80 and CSS on web): the light floating glass picks
  color up from. Use it only behind real media or content (a cover photo, an
  artwork), positioned absolutely behind that block, with theme colors
  (`theme.colors.accent`) or colors sampled from the media. Never raw hex, and
  never a screen backdrop: with nothing behind it to color, it is decoration.

```tsx
import { AmbientGlow } from "@mrmeg/expo-ui/components/Glass";

<View>
  <AmbientGlow colors={[theme.colors.accent]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 320 }} />
  <Image source={cover} style={{ width: "100%", aspectRatio: 1 }} />
</View>
```

The Material Lab (`looks/material-lab`) shows it all on one screen.
