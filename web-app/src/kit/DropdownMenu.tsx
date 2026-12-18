/**
 * A menu of actions or options from a trigger, with the Expo kit's parts
 * (`@mrmeg/expo-ui/components/DropdownMenu`) on Radix's menu: arrow keys move
 * through the items, typing jumps to one, Enter or Space picks, Escape and a
 * press outside close it, and focus goes back to the trigger.
 *
 *   <DropdownMenu>
 *     <DropdownMenuTrigger asChild><Button preset="outline" rightIcon="chevron-down">Actions</Button></DropdownMenuTrigger>
 *     <DropdownMenuContent>
 *       <DropdownMenuItem onSelect={rename}><Icon name="pencil" size={16} />Rename</DropdownMenuItem>
 *       <DropdownMenuSeparator />
 *       <DropdownMenuItem variant="destructive" onSelect={remove}><Icon name="trash" size={16} />Delete project</DropdownMenuItem>
 *     </DropdownMenuContent>
 *   </DropdownMenu>
 *
 * The menu is named by its trigger. An item reports a pick with `onSelect`
 * (the DOM name for the Expo kit's `onPress`); `event.preventDefault()` there
 * keeps the menu open. A `destructive` item colors its text and its icon,
 * which take the text's color. The highlighted item is drawn with a fill, which
 * is its focus indicator too.
 */
import { DropdownMenu as Primitive } from 'radix-ui'
import type { ComponentProps, HTMLAttributes } from 'react'

import { cx } from './cx'
import styles from './DropdownMenu.module.css'
import { Icon } from './Icon'

export type DropdownMenuProps = ComponentProps<typeof Primitive.Root>

export function DropdownMenu(props: DropdownMenuProps) {
  return <Primitive.Root {...props} />
}

export const DropdownMenuTrigger = Primitive.Trigger
export const DropdownMenuGroup = Primitive.Group
export const DropdownMenuPortal = Primitive.Portal
export const DropdownMenuSub = Primitive.Sub
export const DropdownMenuRadioGroup = Primitive.RadioGroup

export interface DropdownMenuContentProps extends ComponentProps<typeof Primitive.Content> {
  /** Where the menu's layer is placed. @default document.body */
  container?: HTMLElement | null
}

/** Opens below the trigger, at its start edge, and flips or shifts to stay in the window. */
export function DropdownMenuContent({
  container,
  align = 'start',
  sideOffset = 4,
  collisionPadding = 8,
  className,
  ...rest
}: DropdownMenuContentProps) {
  return (
    <Primitive.Portal container={container}>
      <Primitive.Content
        className={cx(styles.content, className)}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        {...rest}
      />
    </Primitive.Portal>
  )
}

export type DropdownMenuItemVariant = 'default' | 'destructive'

export interface DropdownMenuItemProps extends ComponentProps<typeof Primitive.Item> {
  /** Indents the item to line up with checkbox and radio items. */
  inset?: boolean
  /** @default "default" */
  variant?: DropdownMenuItemVariant
}

export function DropdownMenuItem({ inset = false, variant = 'default', className, ...rest }: DropdownMenuItemProps) {
  return (
    <Primitive.Item
      className={cx(styles.item, inset && styles.inset, variant === 'destructive' && styles.destructive, className)}
      {...rest}
    />
  )
}

export type DropdownMenuCheckboxItemProps = ComponentProps<typeof Primitive.CheckboxItem>

/** An option that turns on and off. It stays open after a pick only when `onSelect` prevents the default. */
export function DropdownMenuCheckboxItem({ className, children, ...rest }: DropdownMenuCheckboxItemProps) {
  return (
    <Primitive.CheckboxItem className={cx(styles.item, styles.indicatorItem, className)} {...rest}>
      <span className={styles.indicator}>
        <Primitive.ItemIndicator className={styles.indicatorMark}>
          <Icon name="check" size={16} />
        </Primitive.ItemIndicator>
      </span>
      {children}
    </Primitive.CheckboxItem>
  )
}

export type DropdownMenuRadioItemProps = ComponentProps<typeof Primitive.RadioItem>

/** One choice of a `DropdownMenuRadioGroup`. */
export function DropdownMenuRadioItem({ className, children, ...rest }: DropdownMenuRadioItemProps) {
  return (
    <Primitive.RadioItem className={cx(styles.item, styles.indicatorItem, className)} {...rest}>
      <span className={styles.indicator}>
        <Primitive.ItemIndicator className={styles.indicatorMark}>
          <span className={styles.dot} />
        </Primitive.ItemIndicator>
      </span>
      {children}
    </Primitive.RadioItem>
  )
}

export interface DropdownMenuLabelProps extends ComponentProps<typeof Primitive.Label> {
  inset?: boolean
}

/** Names the items under it. Not a control: the keyboard passes over it. */
export function DropdownMenuLabel({ inset = false, className, ...rest }: DropdownMenuLabelProps) {
  return <Primitive.Label className={cx(styles.label, inset && styles.inset, className)} {...rest} />
}

export type DropdownMenuSeparatorProps = ComponentProps<typeof Primitive.Separator>

export function DropdownMenuSeparator({ className, ...rest }: DropdownMenuSeparatorProps) {
  return <Primitive.Separator className={cx(styles.separator, className)} {...rest} />
}

export interface DropdownMenuShortcutProps extends HTMLAttributes<HTMLSpanElement> {
  /** The shortcut, when not passed as children. */
  text?: string
}

/** A keyboard shortcut at the item's end. It describes; it does not bind the keys. */
export function DropdownMenuShortcut({ text, className, children, ...rest }: DropdownMenuShortcutProps) {
  return (
    <span className={cx(styles.shortcut, className)} {...rest}>
      {text ?? children}
    </span>
  )
}

export interface DropdownMenuSubTriggerProps extends ComponentProps<typeof Primitive.SubTrigger> {
  inset?: boolean
}

/** Opens a `DropdownMenuSubContent` beside the menu: on hover, the right arrow, Enter or Space. */
export function DropdownMenuSubTrigger({ inset = false, className, children, ...rest }: DropdownMenuSubTriggerProps) {
  return (
    <Primitive.SubTrigger className={cx(styles.item, styles.subTrigger, inset && styles.inset, className)} {...rest}>
      {children}
      <Icon name="chevron-right" size={16} className={styles.chevron} />
    </Primitive.SubTrigger>
  )
}

export interface DropdownMenuSubContentProps extends ComponentProps<typeof Primitive.SubContent> {
  container?: HTMLElement | null
}

/** Opens beside its trigger, its first item level with the trigger. */
export function DropdownMenuSubContent({
  container,
  sideOffset = 4,
  alignOffset = -5,
  collisionPadding = 8,
  className,
  ...rest
}: DropdownMenuSubContentProps) {
  return (
    <Primitive.Portal container={container}>
      <Primitive.SubContent
        className={cx(styles.content, styles.subContent, className)}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        collisionPadding={collisionPadding}
        {...rest}
      />
    </Primitive.Portal>
  )
}
