/**
 * A horizontal single choice among a few labels, drawn as the Expo kit draws
 * it on web: a `muted` track with the selected segment raised out of it. The
 * behavior is Radix's radio group, so the control is one tab stop, the arrow
 * keys move the selection, and each segment is a `role="radio"`.
 *
 *   <SegmentedControl aria-label="Range" values={['Day', 'Week', 'Month']} value={range} onValueChange={setRange} />
 *
 * Uncontrolled with no `defaultValue`, the first segment is selected. A value
 * not in `values` selects none. The segments share the width equally; the
 * track is as wide as its parent, or, in a row, as wide as its widest label
 * times the count.
 */
import { RadioGroup as Primitive } from 'radix-ui'
import { useState, type CSSProperties } from 'react'

import { cx } from './cx'
import styles from './SegmentedControl.module.css'

export type SegmentedControlSize = 'md' | 'lg'

export interface SegmentedControlProps {
  /** The segment labels, in order. Each is also its value. */
  values: string[]
  value?: string
  /** For an uncontrolled control. @default the first value */
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  /** `md` is 32px tall, `lg` 44px, a full touch target. @default "md" */
  size?: SegmentedControlSize
  /** Names the control. */
  'aria-label'?: string
  'aria-labelledby'?: string
  name?: string
  id?: string
  className?: string
}

export function SegmentedControl({
  values,
  value,
  defaultValue,
  onValueChange,
  disabled = false,
  size = 'md',
  className,
  ...rest
}: SegmentedControlProps) {
  const [ownValue, setOwnValue] = useState(defaultValue)
  const current = value !== undefined ? value : ownValue
  const selectedIndex = current === undefined ? 0 : values.indexOf(current)
  const selected = selectedIndex >= 0 ? values[selectedIndex] : ''

  return (
    <Primitive.Root
      className={cx(styles.track, styles[size], className)}
      style={{ '--count': Math.max(1, values.length), '--index': Math.max(0, selectedIndex) } as CSSProperties}
      value={selected}
      onValueChange={(next) => {
        if (value === undefined) setOwnValue(next)
        onValueChange?.(next)
      }}
      disabled={disabled}
      orientation="horizontal"
      {...rest}
    >
      {selectedIndex >= 0 && <span aria-hidden className={styles.pill} />}
      {values.map(label => (
        <Primitive.Item key={label} value={label} className={styles.segment}>
          <span className={styles.inner}>
            <span className={styles.label}>{label}</span>
          </span>
        </Primitive.Item>
      ))}
    </Primitive.Root>
  )
}
