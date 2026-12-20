/**
 * The layer's side of `app-host` (`Modules/Host`), the app's own native module
 * for what NitroUI 0.6.1 leaves out: accessibility, text input options, scroll
 * control, a view that lets touches through, haptics, the pasteboard, a
 * keychain store, bar colours and the system alert.
 *
 * The module is compiled into the app, so a change to it needs a native build
 * (`bun run ios`, `bun run android`); an app built before it existed stops at
 * launch with the missing module's name.
 */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { Children, isValidElement } from 'react'
import { Platform } from 'nitro-ui-core'
import { processColor } from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import { setAccessibility, type AccessibilityOptions, type AccessibilityRole } from '@mrmeg/nitro-host'

/** A colour as the 0xRRGGBBAA number native calls take, or undefined when it is not one. */
export function rgba(color: unknown): number | undefined {
  if (typeof color !== 'string' && typeof color !== 'number') return undefined
  try {
    return processColor(color)
  } catch {
    return undefined
  }
}

const ROLES: Record<string, AccessibilityRole> = {
  button: 'button', togglebutton: 'button', menuitem: 'button', imagebutton: 'button', combobox: 'button',
  link: 'link',
  header: 'header', heading: 'header',
  image: 'image', img: 'image',
  text: 'text',
  switch: 'switch',
  checkbox: 'checkbox',
  radio: 'radio',
  tab: 'tab',
  adjustable: 'adjustable', slider: 'adjustable',
  none: 'none', presentation: 'none',
}

function flag(value: unknown): boolean | undefined {
  return value === true || value === false ? value : undefined
}

/** The text a view's children show, as React Native reads a label out of an unlabelled button. */
export function spokenText(children: ReactNode, depth = 0): string {
  if (depth > 6) return ''
  const parts: string[] = []
  Children.forEach(children, child => {
    if (typeof child === 'string' || typeof child === 'number') {
      parts.push(String(child))
    } else if (isValidElement(child)) {
      const props = child.props as { children?: ReactNode; accessibilityLabel?: unknown; 'aria-label'?: unknown; text?: unknown; label?: unknown }
      const named = props.accessibilityLabel ?? props['aria-label']
      if (typeof named === 'string') parts.push(named)
      else if (props.children !== undefined && typeof props.children !== 'function') parts.push(spokenText(props.children, depth + 1))
      else if (typeof props.text === 'string') parts.push(props.text)
      else if (typeof props.label === 'string') parts.push(props.label)
    }
  })
  return parts.filter(part => part !== '').join(' ').trim()
}

export interface AccessibilityDefaults {
  /** React Native's `Pressable` is one element by default. */
  accessible?: boolean
  disabled?: boolean
  /** The label an element without one takes on iOS, which reads nothing from an element's subviews. */
  children?: ReactNode
}

/**
 * React Native's accessibility props (and `testID`) as the native module's
 * options, or undefined when the view sets none of them.
 */
export function accessibilityOf(props: Record<string, unknown>, defaults?: AccessibilityDefaults): AccessibilityOptions | undefined {
  const state = (props.accessibilityState ?? undefined) as { selected?: unknown; disabled?: unknown; checked?: unknown } | undefined
  const value = (props.accessibilityValue ?? undefined) as { text?: unknown; now?: unknown } | undefined
  const named = props.role ?? props.accessibilityRole
  const role = typeof named === 'string' ? ROLES[named] : undefined
  const explicitLabel = props.accessibilityLabel ?? props['aria-label']
  const hidden =
    props.accessibilityElementsHidden === true || props['aria-hidden'] === true || props.importantForAccessibility === 'no-hide-descendants'
  const options: AccessibilityOptions = {}
  if (typeof props.testID === 'string') options.identifier = props.testID
  if (typeof explicitLabel === 'string') options.label = explicitLabel
  if (typeof props.accessibilityHint === 'string') options.hint = props.accessibilityHint
  if (role !== undefined) options.role = role
  if (hidden) options.hidden = true
  const selected = flag(state?.selected) ?? flag(props['aria-selected'])
  if (selected !== undefined) options.selected = selected
  const disabled = flag(state?.disabled) ?? flag(props['aria-disabled']) ?? (defaults?.disabled === true ? true : undefined)
  if (disabled !== undefined) options.disabled = disabled
  const checked = flag(state?.checked) ?? flag(props['aria-checked'])
  if (checked !== undefined) options.checked = checked
  const spoken = value?.text ?? props['aria-valuetext'] ?? value?.now ?? props['aria-valuenow']
  if (typeof spoken === 'string' || typeof spoken === 'number') options.value = String(spoken)
  const accessible = flag(props.accessible)
  if (accessible !== undefined) options.accessible = accessible

  const set = Object.keys(options).length > 0
  if (!set && defaults?.accessible !== true) return undefined
  // An element groups what is inside it. iOS reads only the element's own label, so one without a
  // label takes its children's text; Android reads the children itself.
  if (Platform.OS === 'ios' && options.label === undefined && !hidden && (options.accessible ?? (defaults?.accessible === true || role !== undefined))) {
    const derived = role === 'none' ? '' : spokenText(defaults?.children)
    if (derived !== '') options.label = derived
    else if (options.accessible === undefined && options.role === undefined) return set ? options : undefined
  }
  if (options.accessible === undefined && defaults?.accessible === true && (Platform.OS === 'android' || options.label !== undefined)) {
    options.accessible = true
  }
  return Object.keys(options).length > 0 ? options : undefined
}

/** Keeps a native view's accessibility in step with `options`. A view that never sets any costs one comparison a render. */
export function useAccessibility(view: RefObject<NativeView | null>, options: AccessibilityOptions | undefined): void {
  const applied = useRef<{ view: NativeView | null; key: string }>({ view: null, key: '' })
  const key = options === undefined ? '' : JSON.stringify(options)
  useLayoutEffect(() => {
    const native = view.current
    if (native === null) return
    const last = applied.current
    if (last.view === native && last.key === key) return
    if (last.view !== native && key === '') {
      applied.current = { view: native, key: '' }
      return
    }
    applied.current = { view: native, key: key }
    setAccessibility(native, options ?? {})
  })
}
