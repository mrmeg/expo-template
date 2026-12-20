import type { AccessibilityRole } from './AccessibilityRole'

/**
 * The whole accessibility state of one view. Each call replaces the previous state: an absent field returns to
 * the platform default.
 */
export interface AccessibilityOptions {
  /** UI-test identifier: `accessibilityIdentifier` on iOS, the node's view id resource name (`resource-id`) on Android. */
  identifier?: string
  /** Spoken label: `accessibilityLabel` on iOS, `contentDescription` on Android. */
  label?: string
  /** `accessibilityHint` on iOS, the node's hint text on Android. */
  hint?: string
  role?: AccessibilityRole
  /** Hides the view and its subtree from assistive technology. */
  hidden?: boolean
  selected?: boolean
  /** Reports the element as disabled. It does not change touch handling. */
  disabled?: boolean
  /** Checked state for checkbox, radio and switch roles. */
  checked?: boolean
  /** `accessibilityValue` on iOS, the node's state description on Android 11+. */
  value?: string
  /**
   * Makes the view one accessibility element that groups its subtree. Defaults to true when a label or a role
   * other than `none` is set, otherwise to the view's own default.
   */
  accessible?: boolean
}
