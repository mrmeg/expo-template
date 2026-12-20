/**
 * Sections that open one at a time or several at once, on Radix's primitive:
 * each trigger is a button inside a heading, and the arrow keys move between
 * triggers.
 *
 *   <Accordion type="single" collapsible defaultValue="billing">
 *     <AccordionItem value="billing">
 *       <AccordionTrigger>How does billing work?</AccordionTrigger>
 *       <AccordionContent>Monthly or yearly, cancel anytime.</AccordionContent>
 *     </AccordionItem>
 *   </Accordion>
 *
 * Items are separated by a hairline, with no box around them. The content's
 * height animates; closed content unmounts once the close has run, which drops
 * its state, and `forceMount` keeps it mounted and hidden. The trigger is an
 * `h3` unless `headingLevel` says otherwise.
 */
import { Accordion as Primitive } from 'radix-ui'
import type { ComponentProps } from 'react'

import styles from './Accordion.module.css'
import { cx } from './cx'
import { Icon } from './Icon'

export type AccordionProps = ComponentProps<typeof Primitive.Root>

export function Accordion({ className, ...rest }: AccordionProps) {
  return <Primitive.Root className={cx(styles.root, className)} {...rest} />
}

export type AccordionItemProps = ComponentProps<typeof Primitive.Item>

export function AccordionItem({ className, ...rest }: AccordionItemProps) {
  return <Primitive.Item className={cx(styles.item, className)} {...rest} />
}

export interface AccordionTriggerProps extends ComponentProps<typeof Primitive.Trigger> {
  /** The heading the trigger sits in. @default "h3" */
  headingLevel?: 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
}

export function AccordionTrigger({ headingLevel = 'h3', className, children, ...rest }: AccordionTriggerProps) {
  const Heading = headingLevel
  return (
    <Primitive.Header asChild>
      <Heading className={styles.header}>
        <Primitive.Trigger className={cx(styles.trigger, className)} {...rest}>
          <span className={styles.label}>{children}</span>
          <Icon name="chevron-down" size={16} className={styles.chevron} />
        </Primitive.Trigger>
      </Heading>
    </Primitive.Header>
  )
}

export type AccordionContentProps = ComponentProps<typeof Primitive.Content>

export function AccordionContent({ className, children, ...rest }: AccordionContentProps) {
  return (
    <Primitive.Content className={styles.content} {...rest}>
      <div className={cx(styles.body, className)}>{children}</div>
    </Primitive.Content>
  )
}
