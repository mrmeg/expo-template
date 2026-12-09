---
components: [Image]
use-for: "Any picture"
---

# Image

`@mrmeg/expo-ui/components/Image`, needs `expo-image`. It sizes itself from an aspect ratio instead of fixed pixels, and shows a muted frame while loading and on failure.

```tsx
import { Image } from "@mrmeg/expo-ui/components/Image";

<Image source={photo.url} alt={photo.title} aspectRatio={{ width: photo.width, height: photo.height }} radius="md" />
<Image source={{ uri, cacheKey: item.id }} alt="" style={{ width: 96, height: 96 }} recyclingKey={item.id} />
```

- Pass `aspectRatio` whenever the size is known, for example from upload metadata. The box is then pure style, so a server-rendered page already has the final layout. `aspectRatio="auto"` starts at `fallbackAspectRatio` and moves once the picture loads: one layout shift per mount.
- In a recycled list (FlashList, FlatList cells), set `recyclingKey={item.id}`, or a reused cell flashes the previous picture.
- When the URL changes but the picture does not, as with re-signed URLs, pass `source={{ uri, cacheKey }}` so the cache still hits.
- HEIC shows the error state in Chrome, which has no HEIC decoder, while iOS and Safari decode it. Convert to JPEG or WebP before serving to the web; `@mrmeg/expo-media`'s processing does.
- On web, `expo-image` adds its `<img>` after mount, so server HTML has the sized, muted frame but no `<img>`, unless `placeholder` is a low-resolution URL.
