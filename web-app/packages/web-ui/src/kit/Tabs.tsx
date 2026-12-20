/**
 * In-page tabs on Radix's primitive: a `tablist` whose arrow keys move between
 * tabs, and one panel per tab. The variants and sizes are the Expo kit's:
 * `underline` marks the selected tab with a bar, `pill` raises it out of a
 * muted track.
 *
 *   <Tabs defaultValue="account" variant="pill">
 *     <TabsList aria-label="Settings">
 *       <TabsTrigger value="account">Account</TabsTrigger>
 *       <TabsTrigger value="billing">Billing</TabsTrigger>
 *     </TabsList>
 *     <TabsContent value="account">…</TabsContent>
 *     <TabsContent value="billing">…</TabsContent>
 *   </Tabs>
 *
 * The Expo kit's compound names work too (`Tabs.List`, `Tabs.Trigger`,
 * `Tabs.Trigger.Text`, `Tabs.Content`). A label is plain text here; wrap it
 * in `TabsTriggerText` only to cut a long one to a line.
 */
import { Tabs as Primitive } from 'radix-ui'
import { createContext, use, type ComponentProps, type HTMLAttributes } from 'react'

import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import styles from './Tabs.module.css'

export type TabsVariant = 'underline' | 'pill'
export type TabsSize = 'sm' | 'md'

const ICON_SIZE: Record<TabsSize, number> = { sm: 16, md: 24 }

const TabsContext = createContext<{ variant: TabsVariant; size: TabsSize }>({ variant: 'underline', size: 'md' })

export interface TabsProps extends ComponentProps<typeof Primitive.Root> {
  /** @default "underline" */
  variant?: TabsVariant
  /** @default "md" */
  size?: TabsSize
}

function TabsRoot({ variant = 'underline', size = 'md', className, ...rest }: TabsProps) {
  return (
    <TabsContext value={{ variant, size }}>
      <Primitive.Root className={cx(styles.root, className)} {...rest} />
    </TabsContext>
  )
}

export type TabsListProps = ComponentProps<typeof Primitive.List>

export function TabsList({ className, ...rest }: TabsListProps) {
  const { variant } = use(TabsContext)
  return <Primitive.List className={cx(styles.list, styles[`list-${variant}`], className)} {...rest} />
}

export interface TabsTriggerProps extends ComponentProps<typeof Primitive.Trigger> {
  /** An icon before the label. */
  icon?: IconName
}

function TabsTriggerBase({ icon, className, children, ...rest }: TabsTriggerProps) {
  const { variant, size } = use(TabsContext)
  return (
    <Primitive.Trigger className={cx(styles.trigger, styles[variant], styles[size], className)} {...rest}>
      <span className={styles.triggerContent}>
        {icon !== undefined && <Icon name={icon} size={ICON_SIZE[size]} />}
        {children}
      </span>
    </Primitive.Trigger>
  )
}

/** A tab's label, cut to one line with an ellipsis when the tab is narrower than it. */
export function TabsTriggerText({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx(styles.triggerText, className)} {...rest} />
}

export type TabsContentProps = ComponentProps<typeof Primitive.Content>

export function TabsContent({ className, ...rest }: TabsContentProps) {
  return <Primitive.Content className={cx(styles.content, className)} {...rest} />
}

export const TabsTrigger = Object.assign(TabsTriggerBase, { Text: TabsTriggerText })

export const Tabs = Object.assign(TabsRoot, {
  List: TabsList,
  Trigger: TabsTrigger,
  Content: TabsContent,
})
