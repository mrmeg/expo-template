---
components: [MediaControlButton, MediaScrubber]
also: [MediaControlButton, MediaScrubber]
use-for: "Icon control over video or images; seek bar"
---

# Media

The media components (`Image`, `Video`, `AudioPlayer`, `MediaViewer`, and these primitives) import from subpaths such as `@mrmeg/expo-ui/components/Video`, so an app pays only for what it uses. None knows about storage; `@mrmeg/expo-media` supplies the data.

- Peers are optional and per component: `expo-image` for `Image`, `expo-video` plus `expo-image` for `Video`, `expo-audio` plus `expo-image` for `AudioPlayer`, and `MediaViewer` needs the peers of what it shows. Install with `npx expo install <name>` for the SDK's version. `expo-audio` adds native code, so a dev client built before it was installed needs a rebuild.
- On iOS 26 the native stack backs out on a horizontal swipe anywhere on the screen, and a JS gesture cannot stop it, so dragging a seek bar (`Video` custom controls, `AudioPlayer`, any `MediaScrubber`) pops the screen. Set `fullScreenGestureEnabled: false` in those screens' stack options; the edge swipe still goes back.
- `MediaControlButton` is for chrome over video or images (a white glyph on a translucent black circle that reads over any frame). On a themed surface use `IconButton`.
- `MediaScrubber`, not `Slider`, for seeking: `Slider` reports no drag start or end, which a seek bar needs to pause and resume playback.
- For custom media UI, the kit's own players are built on `useMediaKeyboard` (`hooks`, web keys on a focused container) and `formatMediaTime`, `mediaTimeA11y` and `useMediaAspectRatio` (`lib`).
