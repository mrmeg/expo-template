/**
 * A side panel, with the Expo kit's parts and variants
 * (`@mrmeg/expo-ui/components/Drawer`).
 *
 * `overlay` (the default) is a modal panel that slides in from `side` over a
 * dimmed page, on Radix's dialog: focus moves in and is trapped, Escape and a
 * press on the backdrop close it, the page stops scrolling, and focus goes back
 * to the trigger.
 *
 *   <Drawer side="left">
 *     <Drawer.Trigger asChild><Button preset="ghost" leftIcon="menu">Menu</Button></Drawer.Trigger>
 *     <Drawer.Content>
 *       <Drawer.Header title="Sample workspace" action={<Drawer.Close asChild><IconButton icon="x" label="Close" /></Drawer.Close>} />
 *       <Drawer.Body>…</Drawer.Body>
 *       <Drawer.Footer>…</Drawer.Footer>
 *     </Drawer.Content>
 *   </Drawer>
 *
 * The header's `title` is the panel's accessible name. A header built from
 * `children` names it with `Drawer.Title` instead.
 *
 * `rail` is a docked sidebar in the page's flow: a strip `collapsedWidth` wide
 * that grows to `expandedWidth`, pushing what sits beside it. `Drawer.ToggleCollapse`
 * expands and collapses it, and with a mouse it also expands while hovered
 * (`expandOnHover`). It is not modal, so none of the overlay's focus or
 * dismissal rules apply to it.
 */
import { Dialog as Primitive, Slot } from 'radix-ui'
import {
  createContext,
  use,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react'

import { cx } from './cx'
import { useDialogReturnFocus } from './Dialog'
import styles from './Drawer.module.css'
import { isToastPress } from './toastPress'

export type DrawerSide = 'left' | 'right'
export type DrawerVariant = 'overlay' | 'rail'

interface DrawerContextValue {
  side: DrawerSide
  width: string
  closeOnBackdropPress: boolean
  variant: DrawerVariant
  /** The rail's own state: the toggle's. */
  expanded: boolean
  setExpanded: (expanded: boolean) => void
  /** What the rail draws: expanded, or hovered with a mouse. */
  shownExpanded: boolean
  setHovered: (hovered: boolean) => void
  collapsedWidth: number
  expandedWidth: number
}

const DrawerContext = createContext<DrawerContextValue | null>(null)

function useDrawerContext(): DrawerContextValue {
  const context = use(DrawerContext)
  if (context === null) throw new Error('Drawer components must be used within a Drawer')
  return context
}

/** Whether the rail draws expanded (toggled open, or hovered), for content that changes in the strip. */
export function useDrawerExpanded(): boolean {
  return useDrawerContext().shownExpanded
}

export interface DrawerProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
  /** @default "left" */
  side?: DrawerSide
  /** The overlay panel's width: px, or a percentage of the window. @default 300 */
  width?: number | `${number}%`
  /** Whether a press on the backdrop closes the overlay panel. Escape still does. @default true */
  closeOnBackdropPress?: boolean
  /** @default "overlay" */
  variant?: DrawerVariant
  /** The rail's width collapsed, in px. @default 72 */
  collapsedWidth?: number
  /** The rail's width expanded, in px. @default 240 */
  expandedWidth?: number
  /** Whether the rail expands while a mouse hovers it. @default true */
  expandOnHover?: boolean
  defaultExpanded?: boolean
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
  children: ReactNode
}

function DrawerRoot({
  open,
  onOpenChange,
  defaultOpen,
  side = 'left',
  width = 300,
  closeOnBackdropPress = true,
  variant = 'overlay',
  collapsedWidth = 72,
  expandedWidth = 240,
  expandOnHover = true,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onExpandedChange,
  children,
}: DrawerProps) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded)
  const expanded = controlledExpanded ?? internalExpanded
  const [hovered, setHovered] = useState(false)
  // Collapsing with the toggle while the pointer is still over the rail keeps it collapsed until the pointer leaves.
  const [hoverSuppressed, setHoverSuppressed] = useState(false)
  const [previousExpanded, setPreviousExpanded] = useState(expanded)
  if (previousExpanded !== expanded) {
    setPreviousExpanded(expanded)
    if (previousExpanded && !expanded && hovered) setHoverSuppressed(true)
  }

  function setExpanded(next: boolean): void {
    if (controlledExpanded === undefined) setInternalExpanded(next)
    onExpandedChange?.(next)
  }

  const context: DrawerContextValue = {
    side,
    width: typeof width === 'number' ? `${width}px` : `${parseFloat(width)}vw`,
    closeOnBackdropPress,
    variant,
    expanded,
    setExpanded,
    shownExpanded: expanded || (expandOnHover && hovered && !hoverSuppressed),
    setHovered(next) {
      setHoverSuppressed(false)
      setHovered(next)
    },
    collapsedWidth,
    expandedWidth,
  }

  if (variant === 'rail') return <DrawerContext value={context}>{children}</DrawerContext>

  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange} defaultOpen={defaultOpen}>
      <DrawerContext value={context}>{children}</DrawerContext>
    </Primitive.Root>
  )
}

export const DrawerTrigger = Primitive.Trigger

export interface DrawerContentProps extends ComponentProps<typeof Primitive.Content> {
  /** Where the overlay's layer is placed. @default document.body */
  container?: HTMLElement | null
}

export function DrawerContent(props: DrawerContentProps) {
  const { variant } = useDrawerContext()
  if (variant === 'overlay') return <DrawerPanel {...props} />
  const { container: _container, ...railProps } = props
  return <DrawerRail {...(railProps as HTMLAttributes<HTMLElement>)} />
}

function DrawerPanel({
  container,
  className,
  style,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onPointerDownOutside,
  ...rest
}: DrawerContentProps) {
  const { side, width, closeOnBackdropPress } = useDrawerContext()
  const focus = useDialogReturnFocus(onOpenAutoFocus, onCloseAutoFocus)
  return (
    <Primitive.Portal container={container}>
      <Primitive.Overlay className={styles.overlay} />
      <Primitive.Content
        className={cx(styles.panel, styles[side], className)}
        style={{ '--drawer-width': width, ...style } as CSSProperties}
        onPointerDownOutside={event => {
          onPointerDownOutside?.(event)
          if (!closeOnBackdropPress || isToastPress(event)) event.preventDefault()
        }}
        {...rest}
        {...focus}
      />
    </Primitive.Portal>
  )
}

function DrawerRail({ className, style, onPointerEnter, onPointerLeave, ...rest }: HTMLAttributes<HTMLElement>) {
  const { side, shownExpanded, setHovered, collapsedWidth, expandedWidth } = useDrawerContext()
  return (
    <nav
      className={cx(styles.rail, styles[`rail-${side}`], className)}
      data-expanded={shownExpanded}
      style={{ '--rail-collapsed': `${collapsedWidth}px`, '--rail-expanded': `${expandedWidth}px`, ...style } as CSSProperties}
      onPointerEnter={event => {
        onPointerEnter?.(event)
        if (event.pointerType === 'mouse') setHovered(true)
      }}
      onPointerLeave={event => {
        onPointerLeave?.(event)
        setHovered(false)
      }}
      {...rest}
    />
  )
}

export interface DrawerHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** A brand or app icon before the title. */
  icon?: ReactNode
  /** The title. It names the panel. */
  title?: ReactNode
  /** A trailing control: a close or a collapse button. */
  action?: ReactNode
}

export function DrawerHeader({ icon, title, action, className, children, ...rest }: DrawerHeaderProps) {
  const structured = icon !== undefined || title !== undefined || action !== undefined
  return (
    <div className={cx(styles.header, structured && styles.structured, className)} {...rest}>
      {structured
        ? (
            <div className={styles.headerRow}>
              {icon !== undefined && <div className={styles.headerIcon}>{icon}</div>}
              {title !== undefined && <DrawerTitle className={styles.headerTitle}>{title}</DrawerTitle>}
              {action !== undefined && <div className={styles.headerAction}>{action}</div>}
            </div>
          )
        : children}
    </div>
  )
}

export type DrawerTitleProps = HTMLAttributes<HTMLHeadingElement>

/** The panel's title and accessible name. `Drawer.Header` draws one from `title`. */
export function DrawerTitle({ className, ...rest }: DrawerTitleProps) {
  const { variant } = useDrawerContext()
  const classes = cx(styles.title, className)
  return variant === 'rail' ? <h2 className={classes} {...rest} /> : <Primitive.Title className={classes} {...rest} />
}

export type DrawerBodyProps = HTMLAttributes<HTMLDivElement>

/**
 * The panel's content, padded `md`. It scrolls when it outgrows the panel.
 * Rows that carry their own inset (`Item`) line up with the header with
 * `style={{ paddingInline: 0 }}`.
 */
export function DrawerBody({ className, ...rest }: DrawerBodyProps) {
  return <div className={cx(styles.body, className)} {...rest} />
}

export type DrawerFooterProps = HTMLAttributes<HTMLDivElement>

export function DrawerFooter({ className, ...rest }: DrawerFooterProps) {
  return <div className={cx(styles.footer, className)} {...rest} />
}

/** Closes the overlay panel. Wrap the kit's `Button` or `IconButton` with `asChild`. */
export const DrawerClose = Primitive.Close

export interface DrawerToggleCollapseProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean
  /** The name while expanded. @default "Collapse sidebar" */
  collapseLabel?: string
  /** The name while collapsed. @default "Expand sidebar" */
  expandLabel?: string
}

/** Expands and collapses the rail. */
export function DrawerToggleCollapse({
  asChild = false,
  collapseLabel = 'Collapse sidebar',
  expandLabel = 'Expand sidebar',
  onClick,
  ...rest
}: DrawerToggleCollapseProps) {
  const { expanded, setExpanded } = useDrawerContext()
  const Element = asChild ? Slot.Root : 'button'
  return (
    <Element
      type={asChild ? undefined : 'button'}
      aria-label={expanded ? collapseLabel : expandLabel}
      aria-expanded={expanded}
      onClick={event => {
        onClick?.(event)
        if (!event.defaultPrevented) setExpanded(!expanded)
      }}
      {...rest}
    />
  )
}

export const Drawer = Object.assign(DrawerRoot, {
  Trigger: DrawerTrigger,
  Content: DrawerContent,
  Header: DrawerHeader,
  Title: DrawerTitle,
  Body: DrawerBody,
  Footer: DrawerFooter,
  Close: DrawerClose,
  ToggleCollapse: DrawerToggleCollapse,
})
