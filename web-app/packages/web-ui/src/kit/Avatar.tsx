/**
 * A profile image with the Expo kit's fallback chain: image, then initials,
 * then an icon. The fallback shows while the image loads and stays if it
 * fails, so a slow network or a dead URL never leaves an empty hole. Built on
 * Radix's avatar, which draws the image only once it has loaded: the server
 * and the first client render draw the fallback, so the tree hydrates as drawn.
 *
 *   <Avatar src={user.avatarUrl} name={user.fullName} />
 *   <Avatar name="Support team" size="lg" />
 *   <Avatar icon="camera" shape="square" />
 *
 * Pass both `src` and `name` when you have both: `name` gives the initials and
 * the accessible name. Without a name or a `label` the avatar is decorative,
 * for one that sits beside the name it stands for.
 *
 * `AvatarGroup` stacks avatars that overlap, each ringed in the page's
 * background, and folds those past `max` into a `+N` tile. Set `size` and
 * `shape` on the group; its avatars inherit them.
 */
import { Avatar as Primitive } from 'radix-ui'
import { Children, createContext, isValidElement, use, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'

import styles from './Avatar.module.css'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

/** A size token, or a diameter in px. */
export type AvatarSize = 'sm' | 'md' | 'lg' | number

export type AvatarShape = 'circle' | 'square'

const SIZE_PX = { sm: 32, md: 40, lg: 48 } as const

function resolveSize(size: AvatarSize): number {
  return typeof size === 'number' ? size : SIZE_PX[size]
}

/**
 * One or two initials from a display name: the first and last words, one for
 * a single word, `""` when there is nothing (the icon shows then). Grapheme
 * safe for accents and emoji, as the Expo kit's.
 */
export function getAvatarInitials(name?: string): string {
  if (name === undefined) return ''
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const picked = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]]
  return picked
    .map(word => Array.from((word ?? '').normalize('NFC'))[0] ?? '')
    .join('')
    .toLocaleUpperCase()
}

type GroupContextValue = { size: AvatarSize; shape: AvatarShape }

const GroupContext = createContext<GroupContextValue | null>(null)

function surfaceStyle(px: number, style?: CSSProperties): CSSProperties {
  return { '--avatar-size': `${px}px`, ...style } as CSSProperties
}

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The image. The initials, then the icon, show while it loads and if it fails. */
  src?: string
  /** A display name: the fallback initials and the accessible name. */
  name?: string
  /** The icon when there is no image and no initials. @default "user" */
  icon?: IconName
  /** Inherited from `AvatarGroup` when unset. @default "md" */
  size?: AvatarSize
  /** Inherited from `AvatarGroup` when unset. @default "circle" */
  shape?: AvatarShape
  /** The accessible name, when it is not `name`. */
  label?: string
}

export function Avatar({ src, name, icon = 'user', size, shape, label, className, style, ...rest }: AvatarProps) {
  const group = use(GroupContext)
  const px = resolveSize(size ?? group?.size ?? 'md')
  const resolvedShape = shape ?? group?.shape ?? 'circle'
  const initials = getAvatarInitials(name)
  const accessibleName = label ?? name

  return (
    <Primitive.Root
      className={cx(styles.avatar, styles[resolvedShape], group !== null && styles.ring, className)}
      style={surfaceStyle(px, style)}
      {...(accessibleName !== undefined && accessibleName !== '' ? { 'role': 'img', 'aria-label': accessibleName } : {})}
      {...rest}
    >
      {src !== undefined && src !== '' && <Primitive.Image className={styles.image} src={src} alt="" />}
      <Primitive.Fallback className={styles.fallback} aria-hidden>
        {initials !== '' ? <span className={styles.initials}>{initials}</span> : <Icon name={icon} size={Math.round(px * 0.5)} />}
      </Primitive.Fallback>
    </Primitive.Root>
  )
}

export interface AvatarGroupProps extends HTMLAttributes<HTMLSpanElement> {
  /** The most avatars to draw; the rest fold into a `+N` tile. `0` draws only the tile. */
  max?: number
  /** For avatars that set none. @default "md" */
  size?: AvatarSize
  /** For avatars that set none. @default "circle" */
  shape?: AvatarShape
  /** Read before the members, hidden from view. @default "<n> avatars" */
  summary?: string
  children?: ReactNode
}

export function AvatarGroup({ max, size = 'md', shape = 'circle', summary, className, children, ...rest }: AvatarGroupProps) {
  // Drops null, false and undefined, so a conditional avatar inflates neither the count nor the tally.
  const items = Children.toArray(children)
  const limit = max !== undefined ? Math.max(0, Math.floor(max)) : null
  const visible = limit !== null ? items.slice(0, limit) : items
  const overflow = items.length - visible.length
  const px = resolveSize(size)
  const tiles = visible.length + (overflow > 0 ? 1 : 0)

  return (
    <span className={cx(styles.group, className)} style={surfaceStyle(px)} {...rest}>
      <span className="visually-hidden">{summary ?? `${items.length} avatars`}</span>
      <GroupContext value={{ size, shape }}>
        {visible.map((child, index) => (
          // Earlier avatars sit on top, so the stack reads from the start.
          <span key={isValidElement(child) && child.key !== null ? child.key : index} className={styles.member} style={{ zIndex: tiles - index }}>
            {child}
          </span>
        ))}
      </GroupContext>
      {overflow > 0 && (
        <span className={styles.member} style={{ zIndex: 0 }} aria-hidden>
          <span className={cx(styles.avatar, styles[shape], styles.ring)} style={surfaceStyle(px)}>
            <span className={styles.initials}>{`+${overflow}`}</span>
          </span>
        </span>
      )}
    </span>
  )
}
