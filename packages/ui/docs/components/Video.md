---
components: [Video]
use-for: "Inline video"
---

# Video

`@mrmeg/expo-ui/components/Video`, needs `expo-video` and `expo-image` (which draws the poster). A black frame sized like `Image`, with the platform's controls (`controls="native"`, the default), themed controls that look the same everywhere (`"custom"`), or none (`"none"`).

```tsx
import { Video } from "@mrmeg/expo-ui/components/Video";

<Video source={clip.url} controls="custom" aspectRatio={{ width: clip.width, height: clip.height }} poster={clip.poster} />
<Video source={clip.url} controls="none" aspectRatio="16:9" autoPlay muted loop />
```

- Pass an explicit `aspectRatio` whenever you know it, for two reasons. The box is pure style, so a server-rendered page has the final layout and nothing shifts. And on native, `"auto"` uses the coded size, which ignores a display-rotation flag: a phone video recorded in portrait can draw a landscape frame with the picture letterboxed inside. Web reports the rotated size.
- Choose `"native"` when people need to pick among subtitle or audio tracks, or want Picture in Picture buttons; `"custom"` toggles one captions track only. expo-video's web player reports no subtitle tracks, so the custom captions button never appears in a browser: use `"native"` there.
- Picture in Picture needs `["expo-video", { supportsPictureInPicture: true }]` in the app config and a new native build; without it `allowsPictureInPicture` does nothing.
- `autoPlay` works in browsers only with `muted`, so pass both for an inline loop. `loop` and `muted` are read once, when `Video` creates its player; to change them later, or with your own `player`, set them on the player.
- Formats are the platform decoder's. H.264 in MP4 is the safe choice; HEVC played in Chrome, Safari and on iOS when tested. HLS (`.m3u8`) plays on iOS, Android and Safari only, because expo-video ships no hls.js on web, so serve MP4 or WebM to other browsers. DASH failed on every surface tested.
- Lifecycle: it pauses on unmount and releases a player it created; a `player` you pass is only paused. Pausing when the screen loses focus is the app's job, since the kit has no router: pause from expo-router's `useIsFocused()`.
- Each player holds a decoder, so a screen of many videos is heavy. Show posters and mount a `Video` when the user taps one.
