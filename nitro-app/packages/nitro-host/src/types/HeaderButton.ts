/** A native navigation bar button descriptor passed to `setHeaderButtons`. */
export interface HeaderButton {
  id: string
  title?: string
  /** SF Symbol name on iOS; common icon names map to built-in Android icons when title is omitted. */
  systemIcon?: string
  /** Color in 0xRRGGBBAA format. */
  tintColor?: number
  disabled?: boolean
  accessibilityLabel?: string
}
