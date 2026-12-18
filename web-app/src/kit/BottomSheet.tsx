/**
 * A sheet from the bottom edge, with the Expo kit's parts and rules
 * (`@mrmeg/expo-ui/components/BottomSheet`), on Radix's dialog: focus moves in
 * and is trapped, Escape and a press on the backdrop close it, the page stops
 * scrolling, and focus goes back to the trigger.
 *
 *   <BottomSheet snapPoints={['40%', '85%']}>
 *     <BottomSheet.Trigger asChild><Button>Share</Button></BottomSheet.Trigger>
 *     <BottomSheet.Content>
 *       <BottomSheet.Handle />
 *       <BottomSheet.Header><BottomSheet.Title>Share report</BottomSheet.Title></BottomSheet.Header>
 *       <BottomSheet.Body>…</BottomSheet.Body>
 *       <BottomSheet.Footer>…</BottomSheet.Footer>
 *     </BottomSheet.Content>
 *   </BottomSheet>
 *
 * Heights are `snapPoints`: px, or a percentage of the window's height. It
 * opens at the largest. Dragging the handle (or the header, or the grabber
 * drawn when there is no `Handle`) moves it: let go and it settles on the
 * nearest snap point, or closes when let go more than 48px below the lowest.
 * Pressing `Handle` walks through the snap points and reverses at either end;
 * with the keyboard, Enter does the same and the up and down arrows step.
 *
 * `closeOnBackdropPress={false}` turns off every dismissal but a close button:
 * the backdrop, Escape and dragging down. The sheet then shows a close button
 * itself, as it does when `Body` scrolls, so a long sheet always has a one-press
 * close: in `Header` when there is one, else in the corner.
 *
 * Name the sheet: a `BottomSheet.Title` (in `Header`) or `aria-label` on
 * `Content`. `onDismissed` runs once the sheet has fully left, which is the
 * moment to open the next modal.
 */
import { Dialog as Primitive } from 'radix-ui'
import {
  Children,
  createContext,
  isValidElement,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'

import styles from './BottomSheet.module.css'
import { cx } from './cx'
import { DialogAfterExit, useDialogReturnFocus } from './Dialog'
import { Icon } from './Icon'
import { isToastPress } from './toastPress'

export type BottomSheetSnapPoint = number | `${number}%`

const DEFAULT_SNAP_POINTS: readonly BottomSheetSnapPoint[] = ['50%']
/** Movement before a press on a drag zone becomes a drag. */
const DRAG_THRESHOLD = 8
/** How far below the lowest snap point a drag has to end to close the sheet. */
const CLOSE_MARGIN = 48

interface BottomSheetContextValue {
  open: boolean
  onOpenChange: (open: boolean) => void
  snapPoints: readonly BottomSheetSnapPoint[]
  snapIndex: number
  setSnapIndex: (index: number) => void
  cycleSnapPoint: () => void
  closeOnBackdropPress: boolean
  closeLabel: string
  scrollable: boolean
  setScrollable: (scrollable: boolean) => void
  hasHeader: boolean
  setHasHeader: (present: boolean) => void
  hasFooter: boolean
  setHasFooter: (present: boolean) => void
  notifyDismissed: () => void
}

const BottomSheetContext = createContext<BottomSheetContextValue | null>(null)

export function useBottomSheetContext(): BottomSheetContextValue {
  const context = use(BottomSheetContext)
  if (context === null) throw new Error('BottomSheet components must be used within a BottomSheet')
  return context
}

/** A snap point as a CSS length: the window's dynamic height for a percentage. */
function snapCss(point: BottomSheetSnapPoint): string {
  return typeof point === 'number' ? `${point}px` : `${parseFloat(point)}dvh`
}

function snapPx(point: BottomSheetSnapPoint, windowHeight: number): number {
  return typeof point === 'number' ? point : (parseFloat(point) / 100) * windowHeight
}

export interface BottomSheetProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Runs once per close, after the sheet has fully left. */
  onDismissed?: () => void
  defaultOpen?: boolean
  /** The heights it rests at, smallest first: px or a percentage of the window. @default ["50%"] */
  snapPoints?: readonly BottomSheetSnapPoint[]
  /** Whether the backdrop, Escape and a drag down close it. Without them it shows a close button. @default true */
  closeOnBackdropPress?: boolean
  /** The name of the close button the sheet adds itself. @default "Close" */
  closeLabel?: string
  children: ReactNode
}

function BottomSheetRoot({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  onDismissed,
  defaultOpen = false,
  snapPoints = DEFAULT_SNAP_POINTS,
  closeOnBackdropPress = true,
  closeLabel = 'Close',
  children,
}: BottomSheetProps) {
  const maxSnapIndex = Math.max(snapPoints.length - 1, 0)
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const open = controlledOpen ?? internalOpen
  const [snap, setSnap] = useState<{ index: number; direction: 1 | -1 }>({ index: maxSnapIndex, direction: -1 })
  const [scrollable, setScrollable] = useState(false)
  const [hasHeader, setHasHeader] = useState(false)
  const [hasFooter, setHasFooter] = useState(false)

  // Every open starts at the largest snap point.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setSnap({ index: maxSnapIndex, direction: -1 })
  }

  const onDismissedRef = useRef(onDismissed)
  useEffect(() => {
    onDismissedRef.current = onDismissed
  })

  const snapIndex = Math.min(Math.max(snap.index, 0), maxSnapIndex)

  const context: BottomSheetContextValue = {
    open,
    onOpenChange(next) {
      if (controlledOpen === undefined) setInternalOpen(next)
      controlledOnOpenChange?.(next)
    },
    snapPoints,
    snapIndex,
    setSnapIndex(index) {
      const clamped = Math.min(Math.max(index, 0), maxSnapIndex)
      setSnap(previous => ({
        index: clamped,
        direction: clamped === 0 ? 1 : clamped === maxSnapIndex ? -1 : previous.direction,
      }))
    },
    cycleSnapPoint() {
      if (maxSnapIndex === 0) return
      setSnap(previous => {
        let direction = previous.direction
        if (previous.index <= 0) direction = 1
        if (previous.index >= maxSnapIndex) direction = -1
        return { index: previous.index + direction, direction }
      })
    },
    closeOnBackdropPress,
    closeLabel,
    scrollable,
    setScrollable,
    hasHeader,
    setHasHeader,
    hasFooter,
    setHasFooter,
    notifyDismissed: () => onDismissedRef.current?.(),
  }

  return (
    <Primitive.Root open={open} onOpenChange={context.onOpenChange}>
      <BottomSheetContext value={context}>{children}</BottomSheetContext>
    </Primitive.Root>
  )
}

export const BottomSheetTrigger = Primitive.Trigger

/** Whether a `BottomSheet.Handle` is among the children, so the sheet draws no grabber of its own. */
function containsPart(node: ReactNode, part: unknown): boolean {
  return Children.toArray(node).some(child => {
    if (!isValidElement(child)) return false
    if (child.type === part) return true
    return containsPart((child.props as { children?: ReactNode }).children, part)
  })
}

interface DragSession {
  pointerId: number
  startY: number
  startHeight: number
  active: boolean
}

/**
 * The drag: a press on a drag zone (`[data-sheet-drag]`) that moves past the
 * threshold. Upward it grows the sheet, downward it slides it; the styles go
 * straight on the element so the content does not re-render per move. On
 * release it settles on the nearest snap point or closes.
 */
function useSheetDrag(sheetRef: { current: HTMLDivElement | null }, context: BottomSheetContextValue) {
  const session = useRef<DragSession | null>(null)
  const suppressClick = useRef(false)
  const latest = useRef(context)
  useEffect(() => {
    latest.current = context
  })

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    suppressClick.current = false
    const sheet = sheetRef.current
    if (event.button !== 0 || sheet === null || !(event.target instanceof Element)) return
    const zone = event.target.closest('[data-sheet-drag]')
    if (zone === null || !sheet.contains(zone)) return
    const control = event.target.closest('button, a, input, textarea, select, [role="button"]')
    if (control !== null && !control.hasAttribute('data-sheet-drag')) return

    const drag: DragSession = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: sheet.getBoundingClientRect().height,
      active: false,
    }
    session.current = drag

    const maxHeight = (): number => {
      const value = parseFloat(getComputedStyle(sheet).maxHeight)
      return Number.isFinite(value) ? value : window.innerHeight
    }

    const onMove = (move: PointerEvent): void => {
      if (move.pointerId !== drag.pointerId) return
      const delta = move.clientY - drag.startY
      if (!drag.active) {
        if (Math.abs(delta) < DRAG_THRESHOLD) return
        drag.active = true
        sheet.dataset.dragging = 'true'
        try {
          sheet.setPointerCapture(move.pointerId)
        } catch {
          // The pointer already left; the window listeners still see it.
        }
      }
      move.preventDefault()
      const predicted = Math.min(maxHeight(), Math.max(0, drag.startHeight - delta))
      sheet.style.height = `${Math.max(predicted, drag.startHeight)}px`
      sheet.style.transform = predicted < drag.startHeight ? `translateY(${drag.startHeight - predicted}px)` : ''
    }

    const end = (up: PointerEvent, cancelled: boolean): void => {
      if (up.pointerId !== drag.pointerId) return
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
      session.current = null
      if (!drag.active) return
      suppressClick.current = true
      delete sheet.dataset.dragging
      const current = latest.current
      const predicted = Math.max(0, drag.startHeight - (up.clientY - drag.startY))
      const limit = maxHeight()
      const heights = current.snapPoints.map(point => Math.min(snapPx(point, window.innerHeight), limit))

      if (!cancelled && current.closeOnBackdropPress && predicted < Math.min(...heights) - CLOSE_MARGIN) {
        // The exit slides on from where the drag left it.
        current.onOpenChange(false)
        requestAnimationFrame(() => {
          if (sheet.dataset.state === 'open') reset(sheet)
        })
        return
      }

      let nearest = current.snapIndex
      if (!cancelled) {
        let distance = Infinity
        heights.forEach((height, index) => {
          if (Math.abs(height - predicted) < distance) {
            distance = Math.abs(height - predicted)
            nearest = index
          }
        })
      }
      // Set the target now, so the sheet eases from where it was let go straight to it.
      const target = current.snapPoints[nearest]
      if (target !== undefined) sheet.style.setProperty('--sheet-height', snapCss(target))
      reset(sheet)
      current.setSnapIndex(nearest)
    }
    const onUp = (up: PointerEvent): void => end(up, false)
    const onCancel = (cancel: PointerEvent): void => end(cancel, true)

    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
  }

  /** After a drag, the browser's click lands on the handle: it must not also change the height. */
  function onClickCapture(event: { preventDefault: () => void; stopPropagation: () => void }): void {
    if (!suppressClick.current) return
    suppressClick.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  return { onPointerDown, onClickCapture }
}

function reset(sheet: HTMLElement): void {
  sheet.style.height = ''
  sheet.style.transform = ''
}

export interface BottomSheetContentProps extends ComponentProps<typeof Primitive.Content> {
  /** Where the sheet's layer is placed. @default document.body */
  container?: HTMLElement | null
}

export function BottomSheetContent({
  container,
  className,
  style,
  children,
  onPointerDownOutside,
  onEscapeKeyDown,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...rest
}: BottomSheetContentProps) {
  const context = useBottomSheetContext()
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const focus = useDialogReturnFocus(onOpenAutoFocus, onCloseAutoFocus)
  const drag = useSheetDrag(sheetRef, context)
  const dismissible = context.closeOnBackdropPress
  const showClose = !dismissible || context.scrollable
  const snapPoint = context.snapPoints[context.snapIndex] ?? DEFAULT_SNAP_POINTS[0]!

  return (
    <Primitive.Portal container={container}>
      <Primitive.Overlay className={styles.overlay} />
      <Primitive.Content
        ref={sheetRef}
        className={cx(styles.sheet, className)}
        style={{ '--sheet-height': snapCss(snapPoint), ...style } as CSSProperties}
        onPointerDownOutside={event => {
          onPointerDownOutside?.(event)
          if (!dismissible || isToastPress(event)) event.preventDefault()
        }}
        onEscapeKeyDown={event => {
          onEscapeKeyDown?.(event)
          if (!dismissible) event.preventDefault()
        }}
        onPointerDown={drag.onPointerDown}
        onClickCapture={drag.onClickCapture}
        {...rest}
        {...focus}
      >
        <DialogAfterExit onExit={context.notifyDismissed} />
        {!containsPart(children, BottomSheetHandle) && <Grabber />}
        {children}
        {showClose && !context.hasHeader && <SheetCloseButton className={styles.floatingClose} />}
      </Primitive.Content>
    </Primitive.Portal>
  )
}

/** The drag zone drawn when the sheet has no `Handle`: a bar, not a control. */
function Grabber() {
  return (
    <div className={styles.grabber} data-sheet-drag aria-hidden>
      <span className={styles.bar} />
    </div>
  )
}

function SheetCloseButton({ className }: { className?: string }) {
  const { closeLabel } = useBottomSheetContext()
  return (
    <Primitive.Close className={cx(styles.close, className)} aria-label={closeLabel}>
      <Icon name="x" size={18} />
    </Primitive.Close>
  )
}

export interface BottomSheetHandleProps extends HTMLAttributes<HTMLButtonElement> {
  /** The handle's name. @default "Change sheet height" */
  label?: string
}

/**
 * The handle: a press walks through the snap points, the arrows step, and a
 * drag moves the sheet. With one snap point there is nothing to press, so it
 * is only the drag bar.
 */
export function BottomSheetHandle({ label = 'Change sheet height', className, onClick, onKeyDown, ...rest }: BottomSheetHandleProps) {
  const { snapPoints, snapIndex, setSnapIndex, cycleSnapPoint } = useBottomSheetContext()
  if (snapPoints.length < 2) return <Grabber />

  function step(event: KeyboardEvent<HTMLButtonElement>): void {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    if (event.key === 'ArrowUp') setSnapIndex(snapIndex + 1)
    else if (event.key === 'ArrowDown') setSnapIndex(snapIndex - 1)
    else return
    event.preventDefault()
  }

  return (
    <button
      type="button"
      className={cx(styles.handle, className)}
      data-sheet-drag
      aria-label={label}
      onClick={event => {
        onClick?.(event)
        if (!event.defaultPrevented) cycleSnapPoint()
      }}
      onKeyDown={step}
      {...rest}
    >
      <span className={styles.bar} />
    </button>
  )
}

export type BottomSheetHeaderProps = HTMLAttributes<HTMLDivElement>

/** The title row. It is a drag zone too, and holds the sheet's own close button when the sheet needs one. */
export function BottomSheetHeader({ className, children, ...rest }: BottomSheetHeaderProps) {
  const { setHasHeader, closeOnBackdropPress, scrollable } = useBottomSheetContext()
  useLayoutEffect(() => {
    setHasHeader(true)
    return () => setHasHeader(false)
  }, [setHasHeader])
  const showClose = (!closeOnBackdropPress || scrollable) && !containsPart(children, BottomSheetClose)
  return (
    <div className={cx(styles.header, className)} data-sheet-drag {...rest}>
      <div className={styles.headerContent}>{children}</div>
      {showClose && <SheetCloseButton />}
    </div>
  )
}

export type BottomSheetTitleProps = ComponentProps<typeof Primitive.Title>

/** The sheet's title and accessible name. */
export function BottomSheetTitle({ className, ...rest }: BottomSheetTitleProps) {
  return <Primitive.Title className={cx(styles.title, className)} {...rest} />
}

export type BottomSheetBodyProps = HTMLAttributes<HTMLDivElement>

/**
 * The content, padded `md`. It scrolls when it outgrows the sheet, and the
 * sheet then shows a close button. Rows that carry their own inset (`Item`)
 * line up with the header with `style={{ paddingInline: 0 }}`.
 */
export function BottomSheetBody({ className, children, ...rest }: BottomSheetBodyProps) {
  const { setScrollable, hasFooter } = useBottomSheetContext()
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    const body = bodyRef.current
    const inner = innerRef.current
    if (body === null || inner === null) return undefined
    const check = (): void => setScrollable(body.scrollHeight > body.clientHeight + 1)
    const observer = new ResizeObserver(check)
    observer.observe(body)
    observer.observe(inner)
    check()
    return () => {
      observer.disconnect()
      setScrollable(false)
    }
  }, [setScrollable])

  return (
    <div ref={bodyRef} className={cx(styles.body, !hasFooter && styles.last, className)} {...rest}>
      {/* Observed for size, so a body that grows past the sheet shows the close button. */}
      <div ref={innerRef}>{children}</div>
    </div>
  )
}

export type BottomSheetFooterProps = HTMLAttributes<HTMLDivElement>

export function BottomSheetFooter({ className, ...rest }: BottomSheetFooterProps) {
  const { setHasFooter } = useBottomSheetContext()
  useLayoutEffect(() => {
    setHasFooter(true)
    return () => setHasFooter(false)
  }, [setHasFooter])
  return <div className={cx(styles.footer, className)} {...rest} />
}

/** Closes the sheet. Wrap the kit's `Button` or `IconButton` with `asChild`. */
export const BottomSheetClose = Primitive.Close

export const BottomSheet = Object.assign(BottomSheetRoot, {
  Trigger: BottomSheetTrigger,
  Content: BottomSheetContent,
  Handle: BottomSheetHandle,
  Header: BottomSheetHeader,
  Title: BottomSheetTitle,
  Body: BottomSheetBody,
  Footer: BottomSheetFooter,
  Close: BottomSheetClose,
})
