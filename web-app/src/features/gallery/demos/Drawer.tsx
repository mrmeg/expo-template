import { useState } from 'react'

import {
  Button,
  Checkbox,
  Icon,
  IconButton,
  Item,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  notify,
  Text,
  type IconName,
} from '@mrmeg/web-ui'
import { Drawer, useDrawerExpanded } from '@mrmeg/web-ui/kit/Drawer'

import { Example } from '../Example'

const PLACES: readonly { icon: IconName; label: string }[] = [
  { icon: 'inbox', label: 'Inbox' },
  { icon: 'folder', label: 'Projects' },
  { icon: 'calendar', label: 'Calendar' },
  { icon: 'settings', label: 'Settings' },
]

function NavigationDrawer() {
  const [open, setOpen] = useState(false)
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <Drawer.Trigger asChild>
        <Button preset="outline" leftIcon="menu">Menu</Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Header
          icon={<Icon name="layers" size={20} />}
          title="Sample workspace"
          action={(
            <Drawer.Close asChild>
              <IconButton icon="x" label="Close menu" />
            </Drawer.Close>
          )}
        />
        <Drawer.Body style={{ paddingInline: 0 }}>
          <ItemGroup>
            {PLACES.map(place => (
              <Item
                key={place.label}
                onClick={() => {
                  setOpen(false)
                  notify.info(`${place.label} is a sample destination`)
                }}
              >
                <ItemMedia><Icon name={place.icon} size={20} /></ItemMedia>
                <ItemContent><ItemTitle>{place.label}</ItemTitle></ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </Drawer.Body>
        <Drawer.Footer>
          <Drawer.Close asChild>
            <Button preset="ghost" leftIcon="log-out" fullWidth>Sign out of the sample</Button>
          </Drawer.Close>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

function FiltersDrawer() {
  const [open, setOpen] = useState(false)
  return (
    <Drawer side="right" width={340} open={open} onOpenChange={setOpen}>
      <Drawer.Trigger asChild>
        <Button preset="outline" leftIcon="sliders-horizontal">Filters</Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Header
          title="Filters"
          action={(
            <Drawer.Close asChild>
              <IconButton icon="x" label="Close filters" />
            </Drawer.Close>
          )}
        />
        <Drawer.Body>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
            <Text as="h3" semantic="eyebrow">Status</Text>
            <Checkbox label="Open" defaultChecked />
            <Checkbox label="In review" defaultChecked />
            <Checkbox label="Done" />
          </div>
        </Drawer.Body>
        <Drawer.Footer>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)' }}>
            <Drawer.Close asChild>
              <Button preset="ghost">Cancel</Button>
            </Drawer.Close>
            <Button
              onClick={() => {
                setOpen(false)
                notify.success('Sample filters applied')
              }}
            >
              Apply filters
            </Button>
          </div>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

function PinnedDrawer() {
  return (
    <Drawer closeOnBackdropPress={false} width={280}>
      <Drawer.Trigger asChild>
        <Button preset="outline">Open pinned drawer</Button>
      </Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Header title="Pinned" />
        <Drawer.Body>
          <Text size="base" tone="dim">A press on the backdrop does nothing here. Escape and the button below close it.</Text>
        </Drawer.Body>
        <Drawer.Footer>
          <Drawer.Close asChild>
            <Button fullWidth>Close drawer</Button>
          </Drawer.Close>
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}

function RailRows() {
  const expanded = useDrawerExpanded()
  return (
    <div role="list">
      {PLACES.map(place => (
        <Item
          key={place.label}
          aria-label={expanded ? undefined : place.label}
          title={expanded ? undefined : place.label}
          onClick={() => notify.info(`${place.label} is a sample destination`)}
        >
          <ItemMedia><Icon name={place.icon} size={20} /></ItemMedia>
          {expanded && <ItemContent><ItemTitle>{place.label}</ItemTitle></ItemContent>}
        </Item>
      ))}
    </div>
  )
}

function RailToggle() {
  const expanded = useDrawerExpanded()
  return (
    <Drawer.ToggleCollapse asChild>
      <IconButton icon="panel-left" label={expanded ? 'Collapse sidebar' : 'Expand sidebar'} />
    </Drawer.ToggleCollapse>
  )
}

function RailDrawer() {
  return (
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: 320,
        border: '1px solid var(--c-border)',
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
      }}
    >
      <Drawer variant="rail" collapsedWidth={52} expandedWidth={220}>
        <Drawer.Content aria-label="Sample sections">
          <Drawer.Header style={{ display: 'flex', justifyContent: 'center', paddingInline: 'var(--space-smd)' }}>
            <RailToggle />
          </Drawer.Header>
          <Drawer.Body style={{ paddingInline: 0 }}>
            <RailRows />
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
      <div style={{ flex: '1 1 0', minWidth: 0, padding: 'var(--space-md)' }}>
        <Text size="base" tone="dim">
          The rail sits in the page&apos;s flow and pushes this column as it grows. With a mouse it expands while hovered.
        </Text>
      </div>
    </div>
  )
}

export default function DrawerDemo() {
  return (
    <>
      <Example
        title="Navigation"
        description="From the left, the default. Focus moves into the panel, and Escape or a press on the backdrop closes it."
      >
        <NavigationDrawer />
      </Example>
      <Example title="From the right" description="A panel of options beside the content they change.">
        <FiltersDrawer />
      </Example>
      <Example
        title="Backdrop does not close it"
        description="closeOnBackdropPress={false}: for a panel with work in it that a stray press should not lose."
      >
        <PinnedDrawer />
      </Example>
      <Example
        title="Rail"
        description={'variant="rail": a docked sidebar, not a modal. The toggle expands and collapses it.'}
        layout="column"
      >
        <RailDrawer />
      </Example>
    </>
  )
}
