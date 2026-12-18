/**
 * `expo-image-picker`. NitroUI 0.6.1 has no photo library or camera picker, so
 * every request ends as if the person cancelled, and permission is reported
 * as not granted so a screen explains instead of waiting.
 */
import { noteUnsupported } from '~/rn/unsupported'

export const MediaTypeOptions = { All: 'All', Images: 'Images', Videos: 'Videos' } as const
export const UIImagePickerPresentationStyle = { AUTOMATIC: 'automatic', FULL_SCREEN: 'fullScreen', PAGE_SHEET: 'pageSheet' } as const
export const CameraType = { front: 'front', back: 'back' } as const
export const PermissionStatus = { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' } as const

export interface ImagePickerAsset {
  uri: string
  width: number
  height: number
  type?: 'image' | 'video' | 'livePhoto' | 'pairedVideo'
  fileName?: string | null
  fileSize?: number
  mimeType?: string
  duration?: number | null
  assetId?: string | null
}

export type ImagePickerResult = { canceled: true; assets: null } | { canceled: false; assets: ImagePickerAsset[] }

const CANCELED: ImagePickerResult = { canceled: true, assets: null }
const PERMISSION = { status: 'denied' as const, granted: false, canAskAgain: false, expires: 'never' as const, accessPrivileges: 'none' as const }

export function launchImageLibraryAsync(_options?: unknown): Promise<ImagePickerResult> {
  noteUnsupported('Photo library picker', 'NitroUI has no picker; the request ends as cancelled')
  return Promise.resolve(CANCELED)
}

export function launchCameraAsync(_options?: unknown): Promise<ImagePickerResult> {
  noteUnsupported('Camera', 'NitroUI has no camera; the request ends as cancelled')
  return Promise.resolve(CANCELED)
}

export function requestMediaLibraryPermissionsAsync(): Promise<typeof PERMISSION> {
  return Promise.resolve(PERMISSION)
}
export function requestCameraPermissionsAsync(): Promise<typeof PERMISSION> {
  return Promise.resolve(PERMISSION)
}
export function getMediaLibraryPermissionsAsync(): Promise<typeof PERMISSION> {
  return Promise.resolve(PERMISSION)
}
export function getCameraPermissionsAsync(): Promise<typeof PERMISSION> {
  return Promise.resolve(PERMISSION)
}
