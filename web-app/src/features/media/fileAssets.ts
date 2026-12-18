/**
 * Browser files as the upload queue's input. The Expo screen picks with
 * `@mrmeg/expo-media/picker`, which is `expo-image-picker` and does not load
 * here; a browser hands over `File`s from `<input type="file">` or a drop, and
 * this is the part of the picker's `toPickedMediaAsset` that applies to them:
 * an id, an object URL (the queue's preview, and what the video thumbnail
 * step reads), the bytes, the declared type and the size. Width and height
 * are left out: `processAsset` measures what the picker did not report.
 */
import { contentTypeFromFileName } from '@mrmeg/expo-media/processing'
import type { PickedMediaAsset } from '@mrmeg/expo-media/upload-queue'

function newAssetId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** One `File` as a picked asset. The queue revokes its `blob:` URL when the row is removed or cleared. */
export function fileToPickedAsset(file: File, index: number): PickedMediaAsset {
  const declared = file.type === '' ? contentTypeFromFileName(file.name) ?? '' : file.type
  return {
    id: newAssetId(),
    uri: URL.createObjectURL(file),
    blob: file,
    contentType: file.type === '' ? null : file.type,
    fileName: file.name === '' ? `file-${index + 1}` : file.name,
    size: file.size,
    kind: declared.startsWith('video/') ? 'video' : 'image',
  }
}

/** True when a drag carries files (not text or a link dragged out of the page). */
export function dragHasFiles(event: DragEvent): boolean {
  return event.dataTransfer !== null && Array.from(event.dataTransfer.types).includes('Files')
}
