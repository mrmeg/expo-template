/**
 * A binary setting on Radix's switch: a `button` with `role="switch"` to
 * assistive tech and the keyboard (Space and Enter toggle it), drawn as the
 * Expo kit's track and thumb. The on-track is `primary`.
 *
 * A switch has no visible label of its own. In a settings row, name it by the
 * row's title:
 *
 *   <Item>
 *     <ItemContent><ItemTitle id="push-title">Push notifications</ItemTitle></ItemContent>
 *     <ItemActions><Switch aria-labelledby="push-title" checked={on} onCheckedChange={setOn} /></ItemActions>
 *   </Item>
 *
 * Elsewhere, pass `aria-label`.
 */
import { Switch as Primitive } from 'radix-ui'
import type { ButtonHTMLAttributes, CSSProperties, Ref } from 'react'

import { cx } from './cx'
import { Spinner } from './Spinner'
import styles from './Switch.module.css'

export type SwitchVariant = 'default' | 'ios'

export interface SwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'defaultChecked' | 'checked' | 'onChange'> {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  /** `ios` draws no text inside the track. @default "default" */
  variant?: SwitchVariant
  /** Text inside the track while on, a third of its height. The state is announced either way. */
  labelOn?: string
  /** Text inside the track while off. */
  labelOff?: string
  /** The track in px. @default { width: 44, height: 24 } */
  size?: { width: number; height: number }
  /** The thumb's diameter in px. @default 20 */
  thumbSize?: number
  /** Shows a spinner in the thumb and marks the switch busy. */
  loading?: boolean
  required?: boolean
  name?: string
  /** The value submitted with a form while on. @default "on" */
  value?: string
  ref?: Ref<HTMLButtonElement>
}

export function Switch({
  variant = 'default',
  labelOn,
  labelOff,
  size,
  thumbSize,
  loading = false,
  required,
  className,
  style,
  ...rest
}: SwitchProps) {
  // The geometry rides on custom properties, so the stylesheet derives the
  // thumb's inset and travel and the label size from it.
  const geometry: Record<string, string> = {}
  if (size !== undefined) {
    geometry['--switch-width'] = `${size.width}px`
    geometry['--switch-height'] = `${size.height}px`
  }
  if (thumbSize !== undefined) geometry['--switch-thumb'] = `${thumbSize}px`
  const showLabels = variant !== 'ios'
  const thumbHeight = thumbSize ?? 20

  return (
    <Primitive.Root
      className={cx(styles.root, className)}
      style={{ ...geometry, ...style } as CSSProperties}
      aria-busy={loading || undefined}
      // Announced, not enforced: see the note in `Checkbox.tsx`.
      aria-required={required || undefined}
      {...rest}
    >
      <span aria-hidden className={styles.track} />
      {showLabels && labelOn !== undefined && (
        <span aria-hidden className={cx(styles.label, styles.labelOn)}>
          {labelOn}
        </span>
      )}
      <Primitive.Thumb className={styles.thumb}>
        {loading && <Spinner size={Math.max(10, thumbHeight - 6)} className={styles.spinner} />}
      </Primitive.Thumb>
      {showLabels && labelOff !== undefined && (
        <span aria-hidden className={cx(styles.label, styles.labelOff)}>
          {labelOff}
        </span>
      )}
    </Primitive.Root>
  )
}
