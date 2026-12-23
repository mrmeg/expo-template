import { useState } from 'react'

import { Button, Icon, Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle, notify, Text, type IconName } from '@mrmeg/web-ui'
import { BottomSheet } from '@mrmeg/web-ui/kit/BottomSheet'

import { Example } from '../Example'

function DefaultSheet() {
  return (
    <BottomSheet>
      <BottomSheet.Trigger asChild>
        <Button preset="outline">Open sheet</Button>
      </BottomSheet.Trigger>
      <BottomSheet.Content aria-label="Sample sheet">
        <BottomSheet.Body>
          <Text size="base">Drag the bar down, press outside or press Escape to close.</Text>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

function SnapSheet() {
  return (
    <BottomSheet snapPoints={['30%', '70%']}>
      <BottomSheet.Trigger asChild>
        <Button preset="outline">30% and 70%</Button>
      </BottomSheet.Trigger>
      <BottomSheet.Content aria-label="Two heights">
        <BottomSheet.Handle />
        <BottomSheet.Body>
          <Text size="base">
            Two heights. Press the handle to switch, drag it to pick one, or focus it and use the up and down arrows.
          </Text>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

const SHARE_TARGETS: readonly { icon: IconName; title: string; description: string }[] = [
  { icon: 'link-horizontal', title: 'Copy link', description: 'Anyone with the sample link can view' },
  { icon: 'mail', title: 'Send by email', description: 'Opens a sample message' },
  { icon: 'download', title: 'Download as file', description: 'A sample file, nothing is saved' },
]

function ShareSheet() {
  const [open, setOpen] = useState(false)
  return (
    <BottomSheet open={open} onOpenChange={setOpen} snapPoints={[380]}>
      <BottomSheet.Trigger asChild>
        <Button leftIcon="share">Share report</Button>
      </BottomSheet.Trigger>
      <BottomSheet.Content>
        <BottomSheet.Header>
          <BottomSheet.Title>Share sample report</BottomSheet.Title>
        </BottomSheet.Header>
        <BottomSheet.Body style={{ paddingInline: 0 }}>
          <ItemGroup>
            {SHARE_TARGETS.map(target => (
              <Item
                key={target.title}
                onClick={() => {
                  setOpen(false)
                  notify.success(`${target.title}: sample only`)
                }}
              >
                <ItemMedia><Icon name={target.icon} size={20} /></ItemMedia>
                <ItemContent>
                  <ItemTitle>{target.title}</ItemTitle>
                  <ItemDescription>{target.description}</ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </BottomSheet.Body>
        <BottomSheet.Footer>
          <BottomSheet.Close asChild>
            <Button preset="outline" fullWidth>Cancel</Button>
          </BottomSheet.Close>
        </BottomSheet.Footer>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

const SAMPLE_ROWS = Array.from({ length: 24 }, (_, index) => `Sample entry ${index + 1}`)

function ScrollingSheet() {
  return (
    <BottomSheet snapPoints={['45%', '85%']}>
      <BottomSheet.Trigger asChild>
        <Button preset="outline">Long list</Button>
      </BottomSheet.Trigger>
      <BottomSheet.Content>
        <BottomSheet.Handle />
        <BottomSheet.Header>
          <BottomSheet.Title>Sample activity</BottomSheet.Title>
        </BottomSheet.Header>
        <BottomSheet.Body style={{ paddingInline: 0 }}>
          <ItemGroup>
            {SAMPLE_ROWS.map(row => (
              <Item key={row}>
                <ItemContent><ItemTitle>{row}</ItemTitle></ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

function RequiredSheet() {
  return (
    <BottomSheet closeOnBackdropPress={false} snapPoints={[260]} onDismissed={() => notify.info('Sheet dismissed')}>
      <BottomSheet.Trigger asChild>
        <Button preset="outline">Not dismissible</Button>
      </BottomSheet.Trigger>
      <BottomSheet.Content aria-label="Not dismissible">
        <BottomSheet.Body>
          <Text size="base">
            The backdrop, Escape and a drag down do nothing, so the sheet shows its own close button in the corner.
            onDismissed runs once it has fully left.
          </Text>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  )
}

export default function BottomSheetDemo() {
  return (
    <>
      <Example
        title="Default"
        description="Half the window's height. Without a Handle the sheet draws a grabber bar to drag."
      >
        <DefaultSheet />
      </Example>
      <Example
        title="Snap points"
        description="It opens at the largest. Let go of a drag and it settles on the nearest, or closes below the lowest."
      >
        <SnapSheet />
      </Example>
      <Example
        title="Header, body and footer"
        description="The title names the sheet. The header is a drag zone too; the footer keeps clear of the home indicator."
      >
        <ShareSheet />
      </Example>
      <Example
        title="Scrolling body"
        description="When the body outgrows the sheet it scrolls, and the header shows a close button."
      >
        <ScrollingSheet />
      </Example>
      <Example
        title="Not dismissible"
        description="closeOnBackdropPress={false} turns off every dismissal but the close button."
      >
        <RequiredSheet />
      </Example>
    </>
  )
}
