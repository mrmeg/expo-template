/**
 * Modal dialogs, with the Expo kit's parts (`@mrmeg/expo-ui/components/Dialog`)
 * on Radix's primitives: focus moves in and is trapped, Escape and a press on
 * the backdrop close it, the page behind stops scrolling and is hidden from
 * assistive tech, and focus goes back where it was on close.
 *
 *   <Dialog>
 *     <Dialog.Trigger asChild><Button preset="outline">Edit profile</Button></Dialog.Trigger>
 *     <Dialog.Content>
 *       <Dialog.Header>
 *         <Dialog.Title>Edit profile</Dialog.Title>
 *         <Dialog.Description>Changes show on your public page.</Dialog.Description>
 *       </Dialog.Header>
 *       …
 *       <Dialog.Footer>
 *         <Dialog.Close asChild><Button preset="ghost">Cancel</Button></Dialog.Close>
 *         <Button onClick={save}>Save changes</Button>
 *       </Dialog.Footer>
 *     </Dialog.Content>
 *   </Dialog>
 *
 * Every dialog has a `Title`: it is the dialog's accessible name. `AlertDialog`
 * is the same card for a decision the user has to make: the backdrop does not
 * close it, focus starts on `Cancel`, and only `Action` or `Cancel` (or Escape)
 * leaves it. For an alert opened from code, use `Alert.show`.
 */
import { AlertDialog as AlertPrimitive, Dialog as Primitive } from 'radix-ui'
import { useEffect, useRef, type ComponentProps, type HTMLAttributes } from 'react'

import { cx } from './cx'
import styles from './Dialog.module.css'
import { isToastPress } from './toastPress'

type FocusEventHandler = (event: Event) => void

/**
 * What held focus, then the control that opened each menu it sits in: a menu
 * item is gone by the time a dialog it opened closes, and the menu's trigger
 * is where focus belongs then. Radix labels a menu by its trigger.
 */
function focusReturnChain(active: Element | null): HTMLElement[] {
  const chain: HTMLElement[] = []
  let current = active instanceof HTMLElement && active !== document.body ? active : null
  while (current !== null && chain.length < 8) {
    chain.push(current)
    const menu: HTMLElement | null = current.closest('[role="menu"]')
    const opener = menu?.getAttribute('aria-labelledby')
    const next = opener ? document.getElementById(opener) : null
    current = next !== null && next !== current ? next : null
  }
  return chain
}

/**
 * Focus return for a dialog opened without its `Trigger` (from a menu item, a
 * row, `Alert.show`). Radix gives focus back to the trigger it knows, and with
 * none it leaves focus on the page's body. This remembers what held focus when
 * the dialog opened and focuses it again on close, if it is still on the page.
 * Opened from a menu item, it focuses the menu's trigger instead. With a
 * trigger the two agree, so it changes nothing there.
 *
 * Pass the handlers to a Radix `Content`; a caller's own handlers run first and
 * may `preventDefault()` to take over.
 */
export function useDialogReturnFocus(
  onOpenAutoFocus?: FocusEventHandler,
  onCloseAutoFocus?: FocusEventHandler,
): { onOpenAutoFocus: FocusEventHandler; onCloseAutoFocus: FocusEventHandler } {
  const returnTo = useRef<HTMLElement[]>([])
  return {
    onOpenAutoFocus: event => {
      returnTo.current = focusReturnChain(document.activeElement)
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus: event => {
      onCloseAutoFocus?.(event)
      if (event.defaultPrevented) return
      const target = returnTo.current.find(element => element.isConnected)
      returnTo.current = []
      if (target === undefined) return
      event.preventDefault()
      target.focus({ preventScroll: true })
    },
  }
}

/**
 * Placed inside a Radix `Content`, runs `onExit` once that content has left
 * the page, which Radix does when its exit animation ends. The kit's
 * `BottomSheet` (`onDismissed`) and `AlertHost` (the next queued alert) wait
 * on it. The check waits a tick, so the development build's double mount
 * (React's Strict Mode) does not count as a leave.
 */
export function DialogAfterExit({ onExit }: { onExit: () => void }) {
  const latest = useRef(onExit)
  const mounted = useRef(false)
  useEffect(() => {
    latest.current = onExit
  })
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      setTimeout(() => {
        if (!mounted.current) latest.current()
      }, 0)
    }
  }, [])
  return null
}

// ── Dialog ──────────────────────────────────────────────────────────────

export type DialogProps = ComponentProps<typeof Primitive.Root>

function DialogRoot(props: DialogProps) {
  return <Primitive.Root {...props} />
}

export const DialogTrigger = Primitive.Trigger
export const DialogClose = Primitive.Close

export interface DialogContentProps extends ComponentProps<typeof Primitive.Content> {
  /** Where the dialog's layer is placed. @default document.body */
  container?: HTMLElement | null
}

export function DialogContent({ container, className, onOpenAutoFocus, onCloseAutoFocus, onInteractOutside, ...rest }: DialogContentProps) {
  const focus = useDialogReturnFocus(onOpenAutoFocus, onCloseAutoFocus)
  return (
    <Primitive.Portal container={container}>
      {/* The card sits inside the backdrop, so it fades with it as the Expo kit's does. */}
      <Primitive.Overlay className={styles.overlay}>
        <Primitive.Content
          className={cx(styles.content, className)}
          onInteractOutside={(event) => {
            onInteractOutside?.(event)
            if (isToastPress(event)) event.preventDefault()
          }}
          {...rest}
          {...focus}
        />
      </Primitive.Overlay>
    </Primitive.Portal>
  )
}

export type DialogHeaderProps = HTMLAttributes<HTMLDivElement>

/** The title and description, stacked. */
export function DialogHeader({ className, ...rest }: DialogHeaderProps) {
  return <div className={cx(styles.header, className)} {...rest} />
}

export type DialogFooterProps = HTMLAttributes<HTMLDivElement>

/** The actions, at the end of the row. They wrap when the row is too narrow for them. */
export function DialogFooter({ className, ...rest }: DialogFooterProps) {
  return <div className={cx(styles.footer, className)} {...rest} />
}

export type DialogTitleProps = ComponentProps<typeof Primitive.Title>

export function DialogTitle({ className, ...rest }: DialogTitleProps) {
  return <Primitive.Title className={cx(styles.title, className)} {...rest} />
}

export type DialogDescriptionProps = ComponentProps<typeof Primitive.Description>

export function DialogDescription({ className, ...rest }: DialogDescriptionProps) {
  return <Primitive.Description className={cx(styles.description, className)} {...rest} />
}

export const Dialog = Object.assign(DialogRoot, {
  Trigger: DialogTrigger,
  Content: DialogContent,
  Header: DialogHeader,
  Footer: DialogFooter,
  Title: DialogTitle,
  Description: DialogDescription,
  Close: DialogClose,
})

// ── AlertDialog ─────────────────────────────────────────────────────────

export type AlertDialogProps = ComponentProps<typeof AlertPrimitive.Root>

function AlertDialogRoot(props: AlertDialogProps) {
  return <AlertPrimitive.Root {...props} />
}

export const AlertDialogTrigger = AlertPrimitive.Trigger
/** Confirms and closes. Wrap the kit's `Button` with `asChild`. */
export const AlertDialogAction = AlertPrimitive.Action
/** Backs out and closes. Focus starts here when the alert opens. */
export const AlertDialogCancel = AlertPrimitive.Cancel

export interface AlertDialogContentProps extends ComponentProps<typeof AlertPrimitive.Content> {
  /** Where the alert's layer is placed. @default document.body */
  container?: HTMLElement | null
}

export function AlertDialogContent({ container, className, onOpenAutoFocus, onCloseAutoFocus, ...rest }: AlertDialogContentProps) {
  const focus = useDialogReturnFocus(onOpenAutoFocus, onCloseAutoFocus)
  return (
    <AlertPrimitive.Portal container={container}>
      <AlertPrimitive.Overlay className={styles.overlay}>
        <AlertPrimitive.Content className={cx(styles.content, className)} {...rest} {...focus} />
      </AlertPrimitive.Overlay>
    </AlertPrimitive.Portal>
  )
}

export type AlertDialogTitleProps = ComponentProps<typeof AlertPrimitive.Title>

export function AlertDialogTitle({ className, ...rest }: AlertDialogTitleProps) {
  return <AlertPrimitive.Title className={cx(styles.title, className)} {...rest} />
}

export type AlertDialogDescriptionProps = ComponentProps<typeof AlertPrimitive.Description>

export function AlertDialogDescription({ className, ...rest }: AlertDialogDescriptionProps) {
  return <AlertPrimitive.Description className={cx(styles.description, className)} {...rest} />
}

export const AlertDialog = Object.assign(AlertDialogRoot, {
  Trigger: AlertDialogTrigger,
  Content: AlertDialogContent,
  Header: DialogHeader,
  Footer: DialogFooter,
  Title: AlertDialogTitle,
  Description: AlertDialogDescription,
  Action: AlertDialogAction,
  Cancel: AlertDialogCancel,
})
