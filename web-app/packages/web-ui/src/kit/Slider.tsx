/**
 * A number picked on a track: the browser's own `<input type="range">`, drawn
 * with the kit's colors, as the Expo kit draws its web slider. The filled part
 * of the track and the thumb are the accent.
 *
 * Not Radix's slider: that one renders its thumb hidden until the page
 * hydrates, so a server-rendered page would show a bare track first. The
 * native input is complete in the server's markup, works before JavaScript
 * loads, and brings the keyboard (arrows, Page Up and Down, Home and End) and
 * the `slider` role with it.
 *
 * Name it with `aria-label`, or `aria-labelledby` pointing at a `Label`.
 */
import { useState, type CSSProperties, type InputHTMLAttributes, type Ref } from 'react'

import { cx } from './cx'
import styles from './Slider.module.css'

export type SliderSize = 'sm' | 'md'

export interface SliderProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'size' | 'min' | 'max' | 'step'> {
  value?: number
  /** For an uncontrolled slider. @default min */
  defaultValue?: number
  /** Called on every step while dragging and on each key press. */
  onValueChange?: (value: number) => void
  /** @default 0 */
  min?: number
  /** @default 100 */
  max?: number
  /** @default 1 */
  step?: number
  /** `sm` draws a 16px thumb, `md` a 20px one. @default "md" */
  size?: SliderSize
  /** Shows the current value above the track. */
  showValue?: boolean
  /** On the wrapper, for layout. */
  className?: string
  ref?: Ref<HTMLInputElement>
}

export function Slider({
  value,
  defaultValue,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  size = 'md',
  showValue = false,
  disabled = false,
  className,
  style,
  ...rest
}: SliderProps) {
  const [ownValue, setOwnValue] = useState(defaultValue ?? min)
  const current = value ?? ownValue
  const fill = max > min ? Math.min(1, Math.max(0, (current - min) / (max - min))) : 0

  return (
    <div className={cx(styles.wrapper, disabled && styles.disabled, className)}>
      {showValue && (
        <span aria-hidden className={styles.value}>
          {current}
        </span>
      )}
      <input
        type="range"
        className={cx(styles.input, styles[size])}
        min={min}
        max={max}
        step={step}
        value={current}
        disabled={disabled}
        style={{ '--fill': `${Number((fill * 100).toFixed(2))}%`, ...style } as CSSProperties}
        onChange={(event) => {
          const next = Number(event.currentTarget.value)
          if (value === undefined) setOwnValue(next)
          onValueChange?.(next)
        }}
        {...rest}
      />
    </div>
  )
}
