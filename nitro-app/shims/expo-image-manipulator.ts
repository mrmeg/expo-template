/** `expo-image-manipulator`. Not available on NitroUI; see `expo-file-system.ts` for why nothing reaches it. */
export const SaveFormat = { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' } as const
export type SaveFormat = (typeof SaveFormat)[keyof typeof SaveFormat]

export const ImageManipulator = {
  manipulate(): never {
    throw new Error('Image processing is not available on NitroUI.')
  },
}
export type ImageManipulatorContext = never
