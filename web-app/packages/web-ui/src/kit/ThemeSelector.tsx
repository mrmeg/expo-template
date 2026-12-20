/**
 * A compact System, Light and Dark switch wired to the visitor's theme
 * preference (`~/app/theme`). Icon-only by default, sized for a settings
 * row's `ItemActions`, so the whole appearance setting is one row:
 *
 *   <Item>
 *     <ItemContent><ItemTitle id="theme-title">{t('settings.themeTitle')}</ItemTitle></ItemContent>
 *     <ItemActions>
 *       <ThemeSelector aria-labelledby="theme-title" labels={{ system: t('settings.theme.system'), … }} />
 *     </ItemActions>
 *   </Item>
 *
 * `showLabels` shows the text beside each icon and stretches the track to its
 * parent's width. The behavior is Radix's radio group: one tab stop, and the
 * arrow keys move the selection.
 *
 * It reads and writes the stored preference unless `value` and
 * `onValueChange` are passed. The server and the hydrating render see
 * `system` (the server cannot read localStorage), and the stored choice is
 * selected right after, so the markup always hydrates as drawn.
 */
import { RadioGroup as Primitive } from 'radix-ui'

import { setThemePreference, useThemePreference, type ThemePreference } from '../ssr/theme'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import styles from './ThemeSelector.module.css'

export type ThemeSelectorLabels = Record<ThemePreference, string>

export interface ThemeSelectorProps {
  /** The preference to show. Defaults to the stored one. */
  value?: ThemePreference
  /** Called with the chosen preference. Defaults to storing it and repainting the page. */
  onValueChange?: (value: ThemePreference) => void
  /** Each segment's name, and its text with `showLabels`. @default English */
  labels?: Partial<ThemeSelectorLabels>
  /** Shows the label beside each icon and stretches to the parent's width. */
  showLabels?: boolean
  disabled?: boolean
  /** Names the group. In a settings row, point `aria-labelledby` at the row's title instead. */
  'aria-label'?: string
  'aria-labelledby'?: string
  id?: string
  className?: string
}

const DEFAULT_LABELS: ThemeSelectorLabels = { system: 'System', light: 'Light', dark: 'Dark' }

const OPTIONS: readonly { value: ThemePreference; icon: IconName }[] = [
  // A visitor on the web is most often at a desktop.
  { value: 'system', icon: 'monitor' },
  { value: 'light', icon: 'sun' },
  { value: 'dark', icon: 'moon' },
]

function isThemePreference(value: string): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export function ThemeSelector({
  value,
  onValueChange,
  labels,
  showLabels = false,
  disabled = false,
  className,
  ...rest
}: ThemeSelectorProps) {
  const stored = useThemePreference()
  const selected = value ?? stored
  const text: ThemeSelectorLabels = { ...DEFAULT_LABELS, ...labels }

  return (
    <Primitive.Root
      className={cx(styles.track, showLabels ? styles.stretch : styles.compact, className)}
      value={selected}
      onValueChange={(next) => {
        if (!isThemePreference(next) || next === selected) return
        const choose = onValueChange ?? setThemePreference
        choose(next)
      }}
      disabled={disabled}
      orientation="horizontal"
      {...rest}
    >
      {OPTIONS.map(option => (
        <Primitive.Item
          key={option.value}
          value={option.value}
          className={styles.segment}
          aria-label={showLabels ? undefined : text[option.value]}
          title={showLabels ? undefined : text[option.value]}
        >
          <Icon name={option.icon} size={16} />
          {showLabels && <span className={styles.label}>{text[option.value]}</span>}
        </Primitive.Item>
      ))}
    </Primitive.Root>
  )
}
