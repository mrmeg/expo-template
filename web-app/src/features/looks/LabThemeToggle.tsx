/**
 * Shared light / dark / system switcher for the Looks lab screens, matching
 * Expo's `client/showcase/ThemeToggle.tsx`.
 */
import { setThemePreference, useThemePreference, type ThemePreference } from '@mrmeg/web-ui/ssr'
import { SegmentedControl } from '@mrmeg/web-ui'

const OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const LABELS = OPTIONS.map(option => option.label)

export function LabThemeToggle({ className }: { className?: string }) {
  const currentTheme = useThemePreference()
  const activeLabel = OPTIONS.find(option => option.value === currentTheme)?.label ?? 'System'

  return (
    <SegmentedControl
      size="lg"
      aria-label="Theme"
      values={LABELS}
      value={activeLabel}
      className={className}
      onValueChange={(label) => {
        const next = OPTIONS.find(option => option.label === label)
        if (next) setThemePreference(next.value)
      }}
    />
  )
}
