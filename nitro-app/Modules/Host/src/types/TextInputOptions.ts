import type { AutoCapitalize } from './AutoCapitalize'
import type { AutoComplete } from './AutoComplete'
import type { KeyboardType } from './KeyboardType'
import type { ReturnKeyType } from './ReturnKeyType'
import type { TextAlign } from './TextAlign'

/** Native text input settings. Only the fields present change; the rest keep their current value. */
export interface TextInputOptions {
  secureTextEntry?: boolean
  keyboardType?: KeyboardType
  returnKeyType?: ReturnKeyType
  autoCapitalize?: AutoCapitalize
  autoCorrect?: boolean
  autoComplete?: AutoComplete
  /** Text color as 0xRRGGBBAA. */
  color?: number
  /** Placeholder color as 0xRRGGBBAA. Survives later placeholder changes. */
  placeholderColor?: number
  /** Caret and selection color as 0xRRGGBBAA. */
  selectionColor?: number
  textAlign?: TextAlign
  editable?: boolean
}
