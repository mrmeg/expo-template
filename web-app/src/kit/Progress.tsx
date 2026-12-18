/**
 * A linear progress bar on Radix's primitive: a `progressbar` to assistive
 * tech, with its value. Omit `value` for indeterminate; pass one only when it
 * measures real work, such as bytes uploaded.
 *
 *   <Progress label="Uploading photos" value={64} showValue />
 *   <Progress aria-label="Loading results" />
 *
 * A bar needs a name: `label` draws one above it, or `aria-label` (or
 * `aria-labelledby`) names it without text. The value is read as a percent;
 * `valueText` reads it in words instead ("3 of 8 files").
 */
import { Progress as Primitive } from 'radix-ui'
import { useId, type HTMLAttributes, type ReactNode } from 'react'

import { cx } from './cx'
import styles from './Progress.module.css'
import { Text } from './Text'

export type ProgressVariant = 'default' | 'accent' | 'destructive'
export type ProgressSize = 'sm' | 'md' | 'lg'

type ProgressName =
  | { /** Drawn above the bar; also its accessible name. */ label: ReactNode; 'aria-label'?: undefined; 'aria-labelledby'?: undefined }
  | { label?: undefined; 'aria-label': string; 'aria-labelledby'?: undefined }
  | { label?: undefined; 'aria-label'?: undefined; 'aria-labelledby': string }

export type ProgressProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'aria-label' | 'aria-labelledby'> & ProgressName & {
  /** 0 to 100. Omit for indeterminate. */
  value?: number
  /** The fill's color. @default "default" */
  variant?: ProgressVariant
  /** The bar's height: 4, 8 or 12. @default "md" */
  size?: ProgressSize
  /** With `label`, the value beside it: `valueText`, or the percent. */
  showValue?: boolean
  /** The value in words, read instead of the percent. */
  valueText?: string
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value))
}

export function Progress({
  value,
  variant = 'default',
  size = 'md',
  label,
  showValue = false,
  valueText,
  className,
  ...rest
}: ProgressProps) {
  const labelId = useId()
  const determinate = value !== undefined && Number.isFinite(value)
  const clamped = determinate ? clamp(value) : 0
  const spoken = valueText ?? `${Math.round(clamped)}%`

  const bar = (
    <Primitive.Root
      className={cx(styles.track, styles[size], label === undefined && className)}
      value={determinate ? clamped : null}
      max={100}
      getValueLabel={() => spoken}
      aria-labelledby={label !== undefined ? labelId : undefined}
      {...rest}
    >
      <Primitive.Indicator
        className={cx(styles.fill, styles[variant], !determinate && styles.indeterminate)}
        style={determinate ? { transform: `scaleX(${clamped / 100})` } : undefined}
      />
    </Primitive.Root>
  )

  if (label === undefined) return bar

  return (
    <div className={cx(styles.field, className)}>
      <div className={styles.header}>
        <Text as="span" id={labelId} semantic="label">
          {label}
        </Text>
        {showValue && determinate && (
          <Text as="span" size="base" tone="dim" className={styles.value} aria-hidden>
            {spoken}
          </Text>
        )}
      </div>
      {bar}
    </div>
  )
}
