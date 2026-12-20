export interface PickedMediaItem {
  uri: string
  /** 'image' or 'video' */
  type: string
  fileName: string
  mimeType: string
  fileSize: number
  width: number
  height: number
  /** Video duration in milliseconds, or undefined for images. */
  duration?: number
  /** Optional JSON-encoded EXIF dictionary for images. */
  exifJson?: string
}
