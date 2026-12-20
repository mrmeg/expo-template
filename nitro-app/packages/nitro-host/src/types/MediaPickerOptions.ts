export interface MediaPickerOptions {
  /** 'images', 'videos', or 'all' */
  mediaTypes: string
  allowsMultipleSelection: boolean
  /** 0 means unlimited. */
  selectionLimit: number
  orderedSelection: boolean
}
