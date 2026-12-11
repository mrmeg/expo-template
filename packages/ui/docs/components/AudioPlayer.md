---
components: [AudioPlayer]
use-for: "Audio with themed controls"
---

# AudioPlayer

`@mrmeg/expo-ui/components/AudioPlayer`, needs `expo-audio` and `expo-image`. It draws no container: put it in an `Item` row, or a `Card` when it is one item in a collection. `variant="compact"` (default) is one row for voice notes and attachments; `variant="full"` adds artwork, title, subtitle and a speed button, for episodes and tracks.

```tsx
import { AudioPlayer } from "@mrmeg/expo-ui/components/AudioPlayer";

<AudioPlayer source={note.url} title="Voice note" />
```

- Server rendering: `expo-audio`'s web player builds an `HTMLAudioElement`, which a server does not have. `AudioPlayer` renders a disabled shell on the server and creates its player once hydrated. If you create your own player with `useAudioPlayer` (to pass as `player`), do not call it during a server render.
- The audio session is the app's. `AudioPlayer` never calls `setAudioModeAsync`, which is process-wide, so set it once at app start:
  - iOS plays nothing with the silent switch on unless `playsInSilentMode: true`.
  - Background playback needs the `expo-audio` config plugin's `enableBackgroundPlayback` and `shouldPlayInBackground: true`; on Android, sustained background playback also needs `lockScreen`.
  - `lockScreen` (title, subtitle as artist, artwork on the lock screen) requires `interruptionMode: "doNotMix"`.
- Web, remote files: an `<audio>` element plays a file from another origin without CORS. The server must send `Access-Control-Allow-Origin` only when you pass `headers` in the source or create the player with `downloadFirst` or `crossOrigin`.
- `expo-audio`'s web player never reports buffering, so the loading spinner never shows on web.
- Embedded ID3 cover art is not read; `artwork` is the only picture.
