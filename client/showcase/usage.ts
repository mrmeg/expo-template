/**
 * A usage example for each component whose page has neither a playground, which
 * prints its own code, nor an entry in `details.tsx`, which carries one.
 *
 * `__tests__/galleries.test.tsx` fails for a component that has none of the three.
 */
export const COMPONENT_USAGE: Record<string, string> = {
  Alert: `Alert.show({
  title: "Delete this note?",
  message: "You can't undo this.",
  buttons: [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: deleteNote },
  ],
});`,

  AudioPlayer: "<AudioPlayer source={note.url} title=\"Voice note\" />",

  DropdownMenu: `import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mrmeg/expo-ui/components/DropdownMenu";

<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <Button preset="outline" text="Actions" />
  </DropdownMenuTrigger>
  <DropdownMenuContent>
    <DropdownMenuItem onPress={rename}>
      <SansSerifText>Rename</SansSerifText>
    </DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem variant="destructive" onPress={remove}>
      <SansSerifText>Delete</SansSerifText>
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>`,

  MediaGrid: `<MediaGrid
  data={files}
  keyExtractor={(file) => file.key}
  renderTile={({ item, size }) => (
    <MediaTile
      id={item.key}
      kind="image"
      source={{ uri: item.url, cacheKey: item.key }}
      size={size}
      title={item.name}
      onPress={openViewer}
    />
  )}
/>`,

  MediaSelectionBar: `const keys = files.map((file) => file.key);
const selection = useKeySelection(keys); // from "@mrmeg/expo-ui/hooks"

<MediaSelectionBar
  selectedCount={selection.count}
  totalCount={keys.length}
  onToggleAll={selection.toggleAll}
  onClear={selection.clear}
  onDelete={deleteSelected}
/>`,

  MediaTile: `<MediaTile
  id={file.key}
  kind="image"
  source={{ uri: file.url, cacheKey: file.key }}
  size={120}
  title={file.name}
  selected={selection.isSelected(file.key)}
  onPress={openViewer}
  onToggleSelect={selection.toggle}
  onDelete={confirmDelete}
/>`,

  MediaViewer: `const [open, setOpen] = useState<number | null>(null);

<MediaViewer
  items={[
    { type: "image", key: "a", source: { uri: photo.url }, alt: photo.description },
    { type: "video", key: "b", source: clip.url, poster: clip.thumbnail },
  ]}
  visible={open !== null}
  initialIndex={open ?? 0}
  onClose={() => setOpen(null)}
/>`,

  UploadQueue: `// Each entry: { id, fileName, kind, status, progress?, errorMessage? }
<UploadQueue
  title="Uploads"
  entries={uploads}
  onRetry={retry}
  onRemove={remove}
  onClearFinished={clearFinished}
  maxVisible={5}
/>`,

  Video: `<Video
  source={clip.url}
  controls="custom"
  aspectRatio={{ width: clip.width, height: clip.height }}
  poster={clip.poster}
/>`,
};
