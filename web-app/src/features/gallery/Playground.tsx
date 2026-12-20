/**
 * Interactive component playground (`client/showcase/playground.tsx`).
 */
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import { initialValues, type AnyPlayground as GenericAnyPlayground, type Control } from '@/client/logic/showcase/playground'
import { cx, Slider, Switch, TextInput } from '@mrmeg/web-ui'
import { useViewport } from '@mrmeg/web-ui/ssr'

import { CodeSnippet } from './CodeSnippet'
import { GalleryChips } from './GalleryChips'
import styles from './Playground.module.css'
import { Stage } from './Stage'

type AnyPlayground = GenericAnyPlayground<ReactElement>

const SIDE_BY_SIDE_MIN_WIDTH = 1100

export function Playground({
  spec,
  name,
  testID,
}: {
  spec: AnyPlayground
  name: string
  testID?: string
}) {
  const { t } = useTranslation()
  const { width } = useViewport()
  const sideBySide = width >= SIDE_BY_SIDE_MIN_WIDTH

  const [values, setValues] = useState(() => initialValues(spec.controls))
  const changed = Object.entries(spec.controls).some(([key, control]) => values[key] !== control.initial)
  const setValue = (key: string, value: string | number | boolean) =>
    setValues(current => ({ ...current, [key]: value }))

  const entries = Object.entries(spec.controls)

  return (
    <div data-testid={testID}>
      <div className={sideBySide ? styles.rowLayout : undefined}>
        <Stage
          layout={spec.layout}
          className={sideBySide ? styles.stageBeside : undefined}
          testID={testID !== undefined ? `${testID}-stage` : undefined}
        >
          {spec.layout === 'fill' ? (
            spec.render(values)
          ) : (
            <div className={styles.centerRow}>
              <div className={styles.centerColumn}>{spec.render(values)}</div>
            </div>
          )}
        </Stage>

        <div
          className={sideBySide ? styles.controlsBeside : styles.controls}
          data-testid={testID !== undefined ? `${testID}-controls` : undefined}
        >
          {entries.map(([key, control], index) => (
            <div key={key} className={cx(styles.control, index > 0 && styles.controlDivider)}>
              <div className={styles.controlLabel}>{control.label}</div>
              <div className={styles.controlInput}>
                <ControlInput
                  name={name}
                  control={control}
                  value={values[key] ?? control.initial}
                  onChange={value => setValue(key, value)}
                  testID={testID !== undefined ? `${testID}-${key}` : undefined}
                />
              </div>
            </div>
          ))}
          {changed && (
            <button
              type="button"
              onClick={() => setValues(initialValues(spec.controls))}
              data-testid={testID !== undefined ? `${testID}-reset` : undefined}
              className={styles.reset}
            >
              {t('web.gallery.reset')}
            </button>
          )}
        </div>
      </div>

      <div className={styles.code}>
        <CodeSnippet
          label={t('web.gallery.codeLabel')}
          code={spec.code(values)}
          testID={testID !== undefined ? `${testID}-code` : undefined}
        />
      </div>
    </div>
  )
}

function ControlInput({
  name,
  control,
  value,
  onChange,
  testID,
}: {
  name: string
  control: Control
  value: string | number | boolean
  onChange: (value: string | number | boolean) => void
  testID?: string
}) {
  const label = `${name} ${control.label.toLowerCase()}`

  if (control.kind === 'choice') {
    return (
      <GalleryChips
        chips={control.options.map(option => ({ value: option, label: option }))}
        selected={String(value)}
        onSelect={onChange}
        label={label}
        wrap
        testID={testID}
      />
    )
  }

  if (control.kind === 'toggle') {
    return (
      <Switch
        checked={value === true}
        onCheckedChange={onChange}
        aria-label={label}
        data-testid={testID}
      />
    )
  }

  if (control.kind === 'text') {
    return (
      <TextInput
        size="sm"
        wrapperClassName={styles.textField}
        value={String(value)}
        onChange={event => onChange(event.target.value)}
        aria-label={label}
        autoCapitalize="none"
        autoCorrect="off"
        data-testid={testID}
      />
    )
  }

  return (
    <div className={styles.numberRow}>
      <div className={styles.numberSlider} data-testid={testID}>
        <Slider
          value={Number(value)}
          onValueChange={onChange}
          min={control.min}
          max={control.max}
          step={control.step}
          aria-label={label}
        />
      </div>
      <span className={styles.numberValue}>{String(value)}</span>
    </div>
  )
}
