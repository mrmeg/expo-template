/**
 * Content anchored to a trigger, with the Expo kit's parts
 * (`@mrmeg/expo-ui/components/Popover`) on Radix's popover: it opens on a
 * press, Escape and a press outside close it, focus moves in and goes back to
 * the trigger, and it flips or shifts to stay in the window.
 *
 *   <Popover>
 *     <Popover.Trigger asChild><Button preset="outline">Storage</Button></Popover.Trigger>
 *     <Popover.Content>
 *       <Popover.Header><Text semantic="label">Storage</Text></Popover.Header>
 *       <Popover.Body>…</Popover.Body>
 *     </Popover.Content>
 *   </Popover>
 *
 * The popover is a dialog to assistive tech, and `Header` is its name; without
 * one, pass `aria-label` to `Content`. Its height is capped to the room on its
 * side and the content scrolls (`scrollable={false}` for content that brings
 * its own scroller).
 */
import { Popover as Primitive } from 'radix-ui'
import { createContext, use, useId, useLayoutEffect, useState, type ComponentProps, type HTMLAttributes } from 'react'

import { cx } from './cx'
import styles from './Popover.module.css'
import { isToastPress } from './toastPress'

interface PopoverLabelContextValue {
  headerId: string
  setHasHeader: (present: boolean) => void
}

const PopoverLabelContext = createContext<PopoverLabelContextValue | null>(null)

export type PopoverProps = ComponentProps<typeof Primitive.Root>

function PopoverRoot(props: PopoverProps) {
  return <Primitive.Root {...props} />
}

export const PopoverTrigger = Primitive.Trigger
/** Closes the popover. Wrap the kit's `Button` with `asChild`. */
export const PopoverClose = Primitive.Close

export interface PopoverContentProps extends ComponentProps<typeof Primitive.Content> {
  /** Where the popover's layer is placed. @default document.body */
  container?: HTMLElement | null
  /** Scroll the content once it outgrows the room on its side. @default true */
  scrollable?: boolean
}

export function PopoverContent({
  container,
  align = 'center',
  sideOffset = 4,
  collisionPadding = 8,
  scrollable = true,
  className,
  children,
  onInteractOutside,
  ...rest
}: PopoverContentProps) {
  const headerId = useId()
  const [hasHeader, setHasHeader] = useState(false)
  const labelled = rest['aria-label'] === undefined && rest['aria-labelledby'] === undefined && hasHeader
  return (
    <Primitive.Portal container={container}>
      <Primitive.Content
        className={cx(styles.content, scrollable && styles.scrollable, className)}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        aria-labelledby={labelled ? headerId : undefined}
        onInteractOutside={(event) => {
          onInteractOutside?.(event)
          if (isToastPress(event)) event.preventDefault()
        }}
        {...rest}
      >
        <PopoverLabelContext value={{ headerId, setHasHeader }}>{children}</PopoverLabelContext>
      </Primitive.Content>
    </Primitive.Portal>
  )
}

export type PopoverHeaderProps = HTMLAttributes<HTMLDivElement>

/** The heading row, with a hairline under it. Its text names the popover. */
export function PopoverHeader({ className, id, ...rest }: PopoverHeaderProps) {
  const label = use(PopoverLabelContext)
  const setHasHeader = label?.setHasHeader
  useLayoutEffect(() => {
    if (setHasHeader === undefined) return undefined
    setHasHeader(true)
    return () => setHasHeader(false)
  }, [setHasHeader])
  // Inside a popover the header carries the id the popover's name points at.
  return <div id={label?.headerId ?? id} className={cx(styles.header, className)} {...rest} />
}

export type PopoverBodyProps = HTMLAttributes<HTMLDivElement>

export function PopoverBody({ className, ...rest }: PopoverBodyProps) {
  return <div className={cx(styles.body, className)} {...rest} />
}

export type PopoverFooterProps = HTMLAttributes<HTMLDivElement>

/** The actions row, with a hairline above it. */
export function PopoverFooter({ className, ...rest }: PopoverFooterProps) {
  return <div className={cx(styles.footer, className)} {...rest} />
}

export const Popover = Object.assign(PopoverRoot, {
  Trigger: PopoverTrigger,
  Content: PopoverContent,
  Header: PopoverHeader,
  Body: PopoverBody,
  Footer: PopoverFooter,
  Close: PopoverClose,
})
