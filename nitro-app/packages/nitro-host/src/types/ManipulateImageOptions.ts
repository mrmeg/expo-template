export interface ManipulateImageOptions {
  uri: string
  resizeWidth?: number
  resizeHeight?: number
  /** 'jpeg', 'png', or 'webp' */
  format: string
  /** Compression quality from 0 to 1. */
  compress: number
}
