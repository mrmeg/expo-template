---
components: [MediaViewer]
use-for: "Full-screen lightbox over images and videos"
---

# MediaViewer

`@mrmeg/expo-ui/components/MediaViewer`, needs `expo-image` and `expo-video`. Build `items` from the whole list so swiping spans the library, and open it at the one that was tapped.

```tsx
import { MediaViewer, type MediaViewerItem } from "@mrmeg/expo-ui/components/MediaViewer";

const items: MediaViewerItem[] = media.map((m) =>
  m.kind === "video"
    ? { type: "video", key: m.id, source: m.url, poster: m.thumbnail, title: m.name }
    : { type: "image", key: m.id, source: { uri: m.url, cacheKey: m.id }, alt: m.description, title: m.name },
);
const [open, setOpen] = useState<number | null>(null);

<MediaViewer items={items} visible={open !== null} initialIndex={open ?? 0} onClose={() => setOpen(null)} />
```

- `key` must be unique and stable (an id, a storage key): the viewer follows an item by it when `items` changes while open.
- A video whose `source` changes restarts. With signed URLs that a refetch re-signs, snapshot `items` when the viewer opens and pass the snapshot while it is open.
- Keep it out of the first download: load it lazily, through the same `import()` as any lazy `Video`. It imports `Video` and `Image`, and when two lazy chunks each import them, the bundler hoists `expo-video` into the shared bundle that every screen downloads.
- Only the shown page and its two neighbors are mounted, and only the shown page mounts a `Video`, so a list of hundreds stays light and paging away stops playback.
- `autoPlay` starts each video page as it is shown. Set it when the user opened the viewer by tapping a video; a browser that blocks unmuted autoplay leaves the page paused with its play button showing.
