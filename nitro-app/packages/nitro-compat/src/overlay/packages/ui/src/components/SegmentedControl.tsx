/**
 * NitroUI overlay for `SegmentedControl`.
 *
 * Because `bundler/template.ts` forces `SegmentedControl` onto its view-drawn
 * `DrawnSegmentedControl` path (there is no `@expo/ui` native control here), the
 * `appearance="light" | "dark"` prop was ignored and both light and dark showcase
 * examples followed the app's active scheme. This wrapper scopes `ThemeColorScope`
 * to the requested `appearance` palette (matching `raisedSelectionFill`'s pill token
 * for the active scheme) whenever `appearance` differs from the app scheme on `md`.
 */
import { useMemo } from 'react'
import { colors, type ThemeColors } from '@mrmeg/expo-ui/constants/colors'
import { moreContrastColors } from '@mrmeg/expo-ui/constants/contrastThemes'
import { useTheme } from '@mrmeg/expo-ui/hooks/useTheme'
import { useTreatment } from '@mrmeg/expo-ui/hooks/useTreatment'
import { ThemeColorScope } from '@mrmeg/expo-ui/state/themeColorScope'
import { useThemeStore } from '@mrmeg/expo-ui/state/themeStore'
import {
  SegmentedControl as OriginalSegmentedControl,
  type SegmentedControlProps,
} from 'original:packages/ui/src/components/SegmentedControl.tsx'

export type { SegmentedControlProps }

export function SegmentedControl(props: SegmentedControlProps) {
  const { scheme, contrast } = useTheme()
  const selection = useTreatment('segmentedSelection')
  const appearance = props.appearance
  const targetOverride = useThemeStore(s => (appearance ? s.colorOverrides[appearance] : undefined))

  const scopedColors = useMemo<Partial<ThemeColors> | undefined>(() => {
    if (appearance === undefined || props.size === 'lg' || appearance === scheme) {
      return undefined
    }
    const base = (contrast === 'more' ? moreContrastColors : colors)[appearance].colors
    const resolved: ThemeColors = targetOverride ? { ...base, ...targetOverride } : base
    const raised = selection === 'surface' && props.tintColor === undefined
    if (!raised) return resolved
    // `DrawnSegmentedControl` calls `raisedSelectionFill(theme)`, which reads `borderStrong`
    // when `theme.dark` is true and `background` when `theme.dark` is false. Map the slot that
    // the active scheme reads to the requested appearance's pill fill.
    const desiredPill = appearance === 'dark' ? resolved.borderStrong : resolved.background
    return scheme === 'dark'
      ? { ...resolved, borderStrong: desiredPill }
      : { ...resolved, background: desiredPill }
  }, [appearance, props.size, props.tintColor, scheme, contrast, targetOverride, selection])

  if (scopedColors === undefined) {
    return <OriginalSegmentedControl {...props} />
  }

  return (
    <ThemeColorScope colors={{ light: scopedColors, dark: scopedColors }}>
      <OriginalSegmentedControl {...props} />
    </ThemeColorScope>
  )
}
