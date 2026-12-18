/**
 * An icon-only control drawn over video and images: a white glyph on a
 * translucent black circle, which reads over any frame. The Expo kit's
 * `MediaControlButton`, used by `Video`'s custom controls and `MediaViewer`.
 * On a themed surface use `IconButton` instead: a theme's ghost button is dark
 * ink on a dark frame in light mode.
 *
 *   <MediaControlButton icon="play" label="Play" onClick={play} />
 *   <MediaControlButton icon={muted ? 'volume-x' : 'volume-2'} selected={muted} label="Mute" onClick={toggleMute} />
 *
 * The hit area is at least 44px whatever the drawn size, so adjacent `sm`
 * buttons need a 12px gap for their hit areas not to overlap.
 */
import type { ButtonHTMLAttributes, Ref } from 'react'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import chrome from './mediaChrome.module.css'
import styles from './MediaControlButton.module.css'

export type MediaControlButtonSize = 'sm' | 'md' | 'lg'

/** Glyph size per size: the drawn circle is 32, 40 or 56. */
const GLYPH_SIZES: Record<MediaControlButtonSize, number> = { sm: 16, md: 20, lg: 28 }

export interface MediaControlButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label' | 'aria-pressed'> {
  icon: IconName
  /** Required: the button's only accessible name. */
  label: string
  /** @default "md" */
  size?: MediaControlButtonSize
  /** For a toggle such as mute: sets `aria-pressed`. The glyph, not a tint, shows the state. */
  selected?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function MediaControlButton({ icon, label, size = 'md', selected, className, type, ...rest }: MediaControlButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      aria-label={label}
      aria-pressed={selected}
      className={cx(chrome.chrome, styles.button, styles[size], className)}
      {...rest}
    >
      <Icon name={icon} size={GLYPH_SIZES[size]} className={styles.glyph} />
    </button>
  )
}
