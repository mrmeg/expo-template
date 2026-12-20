/**
 * The template web app's token CSS: combines `@mrmeg/web-ui/tokens` with the
 * app styles (`lumen`, `lumen-lit`) and gallery looks (`classic`, `meridian`,
 * `glass`, `editorial`).
 */
import { APP_STYLES } from '@/client/features/app/appStyleStore'
import { DEMO_LOOKS } from '@/client/showcase/looks'
import type { Look } from '@mrmeg/expo-ui/state'
import { getFontFaceCss, getTokenCss, type TokenOverrides } from '@mrmeg/web-ui/tokens'

export const APP_LOOKS: readonly Look[] = [
  ...APP_STYLES.map(option => option.look),
  ...DEMO_LOOKS.map(demo => demo.look),
]

export function getAppTokenCss(overrides?: TokenOverrides): string {
  return getTokenCss(overrides, { looks: APP_LOOKS })
}

export const APP_HEAD_CSS = `${getFontFaceCss()}\n${getAppTokenCss()}`
