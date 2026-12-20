/**
 * `expo-image-manipulator` backed by `Modules/Host` (`ImageProcessor`: ImageIO/UIKit on iOS,
 * ImageDecoder/Bitmap on Android). Decodes HEIC/HEIF, bakes EXIF orientation, resizes, and
 * re-encodes to JPEG, PNG, or WebP in the app cache.
 */
import { MediaProcessing } from '@mrmeg/nitro-host'

export const SaveFormat = { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' } as const
export type SaveFormat = (typeof SaveFormat)[keyof typeof SaveFormat]

export interface SaveOptions {
  format?: SaveFormat
  compress?: number
  base64?: boolean
}

export interface ImageResult {
  uri: string
  width: number
  height: number
  base64?: string
}

export interface ImageRef {
  readonly width: number
  readonly height: number
  saveAsync(options?: SaveOptions): Promise<ImageResult>
  release(): void
}

export interface ImageManipulatorContext {
  resize(size: { width?: number | null; height?: number | null }): ImageManipulatorContext
  renderAsync(): Promise<ImageRef>
  release(): void
}

type ManipulatorSource = string | { uri: string }

function resolveSourceUri(source: ManipulatorSource): string {
  if (typeof source === 'string') return source
  if (source && typeof source.uri === 'string') return source.uri
  throw new Error('ImageManipulator.manipulate expected a URI string or an object with a uri property.')
}

class NativeImageRef implements ImageRef {
  readonly width: number
  readonly height: number
  private readonly sourceUri: string
  private readonly resizeWidth: number | undefined
  private readonly resizeHeight: number | undefined
  private released = false

  constructor(sourceUri: string, width: number, height: number, resizeWidth?: number, resizeHeight?: number) {
    this.sourceUri = sourceUri
    this.width = width
    this.height = height
    this.resizeWidth = resizeWidth
    this.resizeHeight = resizeHeight
  }

  async saveAsync(options?: SaveOptions): Promise<ImageResult> {
    if (this.released) {
      throw new Error('Cannot save a released ImageRef.')
    }
    const format = options?.format ?? SaveFormat.JPEG
    const compress = typeof options?.compress === 'number' && Number.isFinite(options.compress) ? options.compress : 1
    const saved = await MediaProcessing.manipulateImage({
      uri: this.sourceUri,
      resizeWidth: this.resizeWidth,
      resizeHeight: this.resizeHeight,
      format,
      compress,
    })
    return {
      uri: saved.uri,
      width: saved.width,
      height: saved.height,
    }
  }

  release(): void {
    this.released = true
  }
}

class NativeImageManipulatorContext implements ImageManipulatorContext {
  private readonly sourceUri: string
  private targetWidth: number | undefined
  private targetHeight: number | undefined
  private released = false

  constructor(sourceUri: string) {
    this.sourceUri = sourceUri
  }

  resize(size: { width?: number | null; height?: number | null }): ImageManipulatorContext {
    if (typeof size.width === 'number' && size.width > 0) this.targetWidth = Math.round(size.width)
    if (typeof size.height === 'number' && size.height > 0) this.targetHeight = Math.round(size.height)
    return this
  }

  async renderAsync(): Promise<ImageRef> {
    if (this.released) {
      throw new Error('Cannot render a released ImageManipulatorContext.')
    }
    const dims = await MediaProcessing.probeImageDimensions(this.sourceUri)
    const srcW = dims.width
    const srcH = dims.height
    let width = srcW
    let height = srcH
    if (this.targetWidth !== undefined && this.targetHeight !== undefined) {
      width = this.targetWidth
      height = this.targetHeight
    } else if (this.targetWidth !== undefined && srcW > 0) {
      width = this.targetWidth
      height = Math.max(1, Math.round(srcH * (this.targetWidth / srcW)))
    } else if (this.targetHeight !== undefined && srcH > 0) {
      height = this.targetHeight
      width = Math.max(1, Math.round(srcW * (this.targetHeight / srcH)))
    }
    return new NativeImageRef(this.sourceUri, width, height, this.targetWidth, this.targetHeight)
  }

  release(): void {
    this.released = true
  }
}

export const ImageManipulator = {
  manipulate(source: ManipulatorSource): ImageManipulatorContext {
    return new NativeImageManipulatorContext(resolveSourceUri(source))
  },
}
