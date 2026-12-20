export type TextFormatAlign = 'start' | 'center' | 'end' | 'justify'

/** A styled run inside a rich attributed Label. Omitted fields inherit from top-level options or the Label. */
export interface TextRunOptions {
  text: string
  /** Color in 0xRRGGBBAA format. */
  color?: number
  fontSize?: number
  fontWeight?: string
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
  letterSpacing?: number
}

/** Rich formatting options applied to a NitroUI Label via `configureText`. */
export interface TextFormatOptions {
  letterSpacing?: number
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
  lineHeight?: number
  textAlign?: TextFormatAlign
  /** Color in 0xRRGGBBAA format. */
  color?: number
  fontSize?: number
  fontWeight?: string
  runs?: readonly TextRunOptions[]
}
