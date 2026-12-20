/**
 * A short hint on hover or keyboard focus, with the Expo kit's parts and
 * variants (`@mrmeg/expo-ui/components/Tooltip`) on Radix's tooltip: it is the
 * trigger's description to assistive tech, Escape hides it, and moving from
 * one trigger to the next shows the next at once.
 *
 *   <Tooltip>
 *     <Tooltip.Trigger asChild><Button preset="outline" onClick={copy}>Copy link</Button></Tooltip.Trigger>
 *     <Tooltip.Content>Anyone with the link can view</Tooltip.Content>
 *   </Tooltip>
 *
 * The trigger must take focus (a button, a link), and must already have a
 * name: the tooltip adds to it. A touch screen has no hover, so a tooltip
 * never holds anything the user needs; put that on the page.
 *
 * The shell mounts `TooltipProvider`, which carries the delays for every
 * tooltip under it. A `Tooltip` outside one brings its own.
 */
import { Tooltip as Primitive } from 'radix-ui'
import { createContext, use, type ComponentProps, type HTMLAttributes, type ReactNode } from 'react'

import { cx } from './cx'
import styles from './Tooltip.module.css'

const ProvidedContext = createContext(false)

export interface TooltipProviderProps {
  /** ms on a trigger before a tooltip shows. @default 700 */
  delayDuration?: number
  /** ms after one hides within which the next shows at once. @default 300 */
  skipDelayDuration?: number
  children: ReactNode
}

export function TooltipProvider({ delayDuration = 700, skipDelayDuration = 300, children }: TooltipProviderProps) {
  return (
    <Primitive.Provider delayDuration={delayDuration} skipDelayDuration={skipDelayDuration}>
      <ProvidedContext value>{children}</ProvidedContext>
    </Primitive.Provider>
  )
}

export interface TooltipProps extends ComponentProps<typeof Primitive.Root> {
  /** Used only when no `TooltipProvider` is above. @default 300 */
  skipDelayDuration?: number
}

function TooltipRoot({ skipDelayDuration, ...props }: TooltipProps) {
  const provided = use(ProvidedContext)
  const root = <Primitive.Root {...props} />
  if (provided) return root
  return (
    <TooltipProvider delayDuration={props.delayDuration} skipDelayDuration={skipDelayDuration}>
      {root}
    </TooltipProvider>
  )
}

export const TooltipTrigger = Primitive.Trigger

/**
 * - `default`: the popover surface, as the kit's other floating surfaces.
 * - `dark`: dark in both schemes' terms: the filled `primary` in light, a
 *   raised `muted` surface in dark.
 * - `light`: light in both: the popover surface in light, the inverted
 *   `foreground` in dark.
 */
export type TooltipVariant = 'default' | 'dark' | 'light'

export interface TooltipContentProps extends ComponentProps<typeof Primitive.Content> {
  /** Where the tooltip's layer is placed. @default document.body */
  container?: HTMLElement | null
  /** @default "default" */
  variant?: TooltipVariant
}

export function TooltipContent({
  container,
  side = 'top',
  align = 'center',
  sideOffset = 4,
  collisionPadding = 8,
  variant = 'default',
  className,
  ...rest
}: TooltipContentProps) {
  return (
    <Primitive.Portal container={container}>
      <Primitive.Content
        className={cx(styles.content, styles[variant], className)}
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        {...rest}
      />
    </Primitive.Portal>
  )
}

export type TooltipBodyProps = HTMLAttributes<HTMLDivElement>

/** A little extra room around richer tooltip content. */
export function TooltipBody({ className, ...rest }: TooltipBodyProps) {
  return <div className={cx(styles.body, className)} {...rest} />
}

export const Tooltip = Object.assign(TooltipRoot, {
  Trigger: TooltipTrigger,
  Content: TooltipContent,
  Body: TooltipBody,
})
