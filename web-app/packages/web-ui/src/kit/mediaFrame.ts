/**
 * Sizing shared by `Image`, `Video` and `MediaViewer`, from the Expo kit's own
 * pure helpers (`packages/ui/src/lib/mediaFrame.ts`): one ratio parser, one
 * rule for `maxHeight` (enforced through the width, so the frame stays
 * centered instead of letterboxed), one `"auto"` state. What this file adds is
 * the step from a React Native style to a DOM one.
 *
 * Pure style, with no measurement: a server-rendered page already carries the
 * final box, so nothing moves when the media arrives.
 */
import type { CSSProperties } from 'react'

import { mediaFrameStyle, type MediaAspectRatio } from '@/packages/ui/src/lib/mediaFrame'

export { parseAspectRatio, useMediaAspectRatio, type MediaAspectRatio } from '@/packages/ui/src/lib/mediaFrame'

/** Corner radius, from the `spacing.radius*` scale: 8 for thumbnails, 14 for tiles, 24 (`2xl`) for hero media. */
export type MediaRadius = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full'

export interface MediaFrameOptions {
  /** A ratio the caller resolved (`useMediaAspectRatio`), or none to let `style` size the frame. */
  ratio?: number
  maxWidth?: number
  maxHeight?: number
  fill?: boolean
  radius?: MediaRadius
}

/** The frame's layout as DOM style: full width at the ratio, capped and centered, or filling a positioned parent. */
export function mediaFrameCss({ ratio, maxWidth, maxHeight, fill, radius = 'none' }: MediaFrameOptions): CSSProperties {
  const native = mediaFrameStyle(
    fill ? { fill: true } : { aspectRatio: ratio as MediaAspectRatio | undefined, maxWidth, maxHeight },
  ) as Record<string, string | number>
  const { alignSelf, ...layout } = native
  return {
    ...(layout as CSSProperties),
    // React Native centers with `alignSelf`; a block box needs auto margins as well.
    ...(alignSelf === 'center' ? { alignSelf: 'center', marginInline: 'auto' } : null),
    borderRadius: `var(--radius-${radius})`,
  }
}
