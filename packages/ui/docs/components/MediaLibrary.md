---
components: [MediaTile, MediaGrid, MediaSelectionBar, UploadQueue]
also: [MediaTile, MediaGrid, MediaSelectionBar, UploadQueue]
use-for: "One square tile of a media library; a grid of square tiles; select-all, count, Clear, Delete (N) over a grid; uploads in progress"
---

# MediaLibrary

Presentational pieces of a media library screen, each from its own subpath (`@mrmeg/expo-ui/components/MediaGrid`). `MediaTile` and `UploadQueue` draw with `Image`, so they need `expo-image`. They know nothing about storage: you pass primitives in and get the tile `id` back in every callback. Compose `MediaSelectionBar` over a `MediaGrid` of `MediaTile`s, with `useKeySelection` (`hooks`) holding the selection and `UploadQueue` beside it.

```tsx
const selection = useKeySelection(files.map((file) => file.key));

<MediaGrid
  data={files}
  keyExtractor={(file) => file.key}
  extraData={selection.selected}
  renderTile={({ item, size }) => (
    <MediaTile
      id={item.key}
      kind="image"
      source={{ uri: item.url, cacheKey: item.key }}
      size={size}
      title={item.name}
      selected={selection.isSelected(item.key)}
      onPress={openViewer}
      onToggleSelect={selection.toggle}
      onDelete={confirmDelete}
    />
  )}
/>
```

- `MediaTile` is memoized, so pass callbacks with a stable identity; an inline arrow redraws every tile on every render. `useKeySelection`'s functions are already stable.
- `mediaGridLayout(width, options)` and `useMediaGridLayout` give the same columns and tile size to a grid of your own.
- `MediaGrid` is a `FlatList`, so it redraws tiles only when `extraData` changes: pass the selection there. It remounts when the column count changes, because `numColumns` cannot change on a mounted list, so scroll position resets on a resize across a column boundary.
- The delete chip and `MediaSelectionBar`'s Delete only report the press. Confirm in your own dialog before deleting.
- Call `useKeySelection`'s `remove(keys)` once a delete succeeds. It prunes keys only when they leave the visible list, and the list may still show the deleted items until it refetches.
