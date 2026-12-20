import type { PickedMediaItem } from './PickedMediaItem'

export interface MediaPickerResult {
  canceled: boolean
  assets: PickedMediaItem[]
}
