/**
 * A one-off disclosure on Radix's primitive: a trigger that opens and closes
 * one region, its height animating. For a list of them, use `Accordion`.
 *
 *   <Collapsible defaultOpen>
 *     <CollapsibleTrigger>Delivery details <Icon name="chevron-down" size={16} /></CollapsibleTrigger>
 *     <CollapsibleContent>…</CollapsibleContent>
 *   </Collapsible>
 *
 * The trigger is a row with its children spread to both ends, as the Expo
 * kit's; `asChild` makes another control (a `Button`) the trigger instead.
 * Closed content unmounts once the close has run, which drops its state;
 * `forceMount` keeps it mounted and hidden.
 */
import { Collapsible as Primitive } from 'radix-ui'
import type { ComponentProps } from 'react'

import styles from './Collapsible.module.css'
import { cx } from './cx'

export type CollapsibleProps = ComponentProps<typeof Primitive.Root>

export function Collapsible({ className, ...rest }: CollapsibleProps) {
  return <Primitive.Root className={cx(styles.root, className)} {...rest} />
}

export type CollapsibleTriggerProps = ComponentProps<typeof Primitive.Trigger>

export function CollapsibleTrigger({ className, asChild, ...rest }: CollapsibleTriggerProps) {
  return <Primitive.Trigger className={cx(!asChild && styles.trigger, className)} asChild={asChild} {...rest} />
}

export type CollapsibleContentProps = ComponentProps<typeof Primitive.Content>

export function CollapsibleContent({ className, ...rest }: CollapsibleContentProps) {
  return <Primitive.Content className={cx(styles.content, className)} {...rest} />
}
