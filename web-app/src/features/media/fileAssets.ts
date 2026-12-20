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

/**
 * Convertible video extensions that browsers often hand over with a blank MIME
 * type and that `contentTypeFromFileName` does not list, matching
 * `FORMATS_NEEDING_CONVERSION` in `@mrmeg/expo-media/processing/video-conversion`.
 */
const EXTRA_VIDEO_MIME_BY_EXTENSION: Record<string, string> = {
  ogv: 'video/ogv',
  wmv: 'video/wmv',
  flv: 'video/x-flv',
  '3gp': 'video/3gp',
}

function extraVideoTypeFromFileName(fileName: string): string | null {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim())
  const ext = match?.[1]?.toLowerCase()
  return ext ? (EXTRA_VIDEO_MIME_BY_EXTENSION[ext] ?? null) : null
}

function newAssetId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** One `File` as a picked asset. The queue revokes its `blob:` URL when the row is removed or cleared. */
export function fileToPickedAsset(file: File, index: number): PickedMediaAsset {
  const rawType = file.type.trim()
  const rawName = typeof file.name === 'string' ? file.name : ''
  const isOpaque = rawType === '' || rawType === 'application/octet-stream' || rawType === 'binary/octet-stream'
  const extraVideoType = isOpaque ? extraVideoTypeFromFileName(rawName) : null
  const inferred = isOpaque ? (contentTypeFromFileName(rawName) ?? extraVideoType ?? '') : rawType
  const kind = inferred.startsWith('video/')
    ? 'video'
    : inferred.startsWith('image/')
      ? 'image'
      : undefined
  return {
    id: newAssetId(),
    uri: URL.createObjectURL(file),
    blob: file,
    // Keep extra convertible video types when the browser gave a blank type so
    // `needsConversion` recognizes them; otherwise let `processAsset` sniff bytes.
    contentType: isOpaque ? extraVideoType : rawType,
    fileName: rawName === '' ? `file-${index + 1}` : rawName,
    size: file.size,
    ...(kind !== undefined ? { kind } : {}),
  }
}

/** True when a drag carries files (not text or a link dragged out of the page). */
export function dragHasFiles(event: DragEvent): boolean {
  return event.dataTransfer !== null && Array.from(event.dataTransfer.types).includes('Files')
}
