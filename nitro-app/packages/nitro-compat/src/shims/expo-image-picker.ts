/**
 * `expo-image-picker` backed by `Modules/Host` (`PHPickerViewController` on iOS,
 * Android Photo Picker on Android). Both system pickers are privacy-preserving
 * and require no photo-library permission prompt.
 */
import { pickMedia as nativePickMedia } from '@mrmeg/nitro-host'
import { noteUnsupported } from '~/rn/unsupported'

export const MediaTypeOptions = { All: 'All', Images: 'Images', Videos: 'Videos' } as const
export const UIImagePickerPresentationStyle = { AUTOMATIC: 'automatic', FULL_SCREEN: 'fullScreen', PAGE_SHEET: 'pageSheet' } as const
export const CameraType = { front: 'front', back: 'back' } as const
export const PermissionStatus = { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' } as const

export type MediaType = 'images' | 'videos' | 'livePhotos'

export interface ImagePickerOptions {
  mediaTypes?: MediaType | MediaType[] | (typeof MediaTypeOptions)[keyof typeof MediaTypeOptions]
  allowsEditing?: boolean
  allowsMultipleSelection?: boolean
  selectionLimit?: number
  orderedSelection?: boolean
  quality?: number
  base64?: boolean
  exif?: boolean
  [key: string]: unknown
}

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
  exif?: Record<string, unknown> | null
  file?: unknown
}

export type ImagePickerResult = { canceled: true; assets: null } | { canceled: false; assets: ImagePickerAsset[] }

export interface PermissionResponse {
  status: 'granted' | 'denied' | 'undetermined'
  granted: boolean
  canAskAgain: boolean
  expires: 'never' | number
  accessPrivileges?: 'all' | 'limited' | 'none'
}

const CANCELED: ImagePickerResult = { canceled: true, assets: null }
const LIBRARY_GRANTED: PermissionResponse = {
  status: 'granted',
  granted: true,
  canAskAgain: true,
  expires: 'never',
  accessPrivileges: 'all',
}
const CAMERA_DENIED: PermissionResponse = {
  status: 'denied',
  granted: false,
  canAskAgain: false,
  expires: 'never',
  accessPrivileges: 'none',
}

/** Normalizes `expo-image-picker` `mediaTypes` (string, array, or legacy enum) to `'images' | 'videos' | 'all'`. */
export function normalizePickerMediaTypes(mediaTypes: ImagePickerOptions['mediaTypes']): 'images' | 'videos' | 'all' {
  if (mediaTypes === undefined) return 'images'
  const list = (Array.isArray(mediaTypes) ? mediaTypes : [mediaTypes]).map(entry => String(entry).toLowerCase())
  if (list.includes('all')) return 'all'
  const wantsImages = list.includes('images') || list.includes('livephotos')
  const wantsVideos = list.includes('videos')
  if (wantsImages && wantsVideos) return 'all'
  if (wantsVideos) return 'videos'
  return 'images'
}

function parseExif(json: string | undefined): Record<string, unknown> | null {
  if (!json) return null
  try {
    const parsed = JSON.parse(json) as unknown
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export async function launchImageLibraryAsync(options?: ImagePickerOptions): Promise<ImagePickerResult> {
  const allowsMultipleSelection = options?.allowsMultipleSelection === true
  const rawLimit = options?.selectionLimit
  const selectionLimit = allowsMultipleSelection
    ? (typeof rawLimit === 'number' && Number.isFinite(rawLimit) && rawLimit >= 0 ? Math.floor(rawLimit) : 0)
    : 1

  const result = await nativePickMedia({
    mediaTypes: normalizePickerMediaTypes(options?.mediaTypes),
    allowsMultipleSelection,
    selectionLimit,
    orderedSelection: options?.orderedSelection === true,
  })

  if (result.canceled || result.assets.length === 0) {
    return CANCELED
  }

  const includeExif = options?.exif !== false
  const assets: ImagePickerAsset[] = result.assets.map(item => ({
    uri: item.uri,
    width: item.width,
    height: item.height,
    type: item.type === 'video' ? 'video' : 'image',
    fileName: item.fileName || null,
    fileSize: item.fileSize,
    mimeType: item.mimeType || undefined,
    duration: item.duration ?? null,
    assetId: null,
    ...(includeExif ? { exif: parseExif(item.exifJson) } : {}),
  }))

  return { canceled: false, assets }
}

export function launchCameraAsync(_options?: ImagePickerOptions): Promise<ImagePickerResult> {
  noteUnsupported('Camera', 'The template app does not offer camera capture on NitroUI; the request ends as cancelled')
  return Promise.resolve(CANCELED)
}

export function requestMediaLibraryPermissionsAsync(): Promise<PermissionResponse> {
  return Promise.resolve(LIBRARY_GRANTED)
}
export function getMediaLibraryPermissionsAsync(): Promise<PermissionResponse> {
  return Promise.resolve(LIBRARY_GRANTED)
}
export function requestCameraPermissionsAsync(): Promise<PermissionResponse> {
  return Promise.resolve(CAMERA_DENIED)
}
export function getCameraPermissionsAsync(): Promise<PermissionResponse> {
  return Promise.resolve(CAMERA_DENIED)
}
