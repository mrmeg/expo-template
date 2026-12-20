import { useState } from 'react'

import { Button, Icon, Text, TextInput } from '@mrmeg/web-ui'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@mrmeg/web-ui/kit/Collapsible'

import { Example } from '../Example'

/** The Expo kit's specimen: open, with a field inside, and a chevron that follows the state. */
function DeliveryDetails() {
  const [open, setOpen] = useState(true)
  const [gateCode, setGateCode] = useState('')
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger>
        <span>Delivery details</span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} style={{ color: 'var(--c-muted-foreground)' }} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', paddingTop: 'var(--space-xs)' }}>
          <Text semantic="caption">Leave instructions for the courier.</Text>
          <TextInput size="sm" label="Gate code" placeholder="Optional" value={gateCode} onChange={event => setGateCode(event.target.value)} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export default function CollapsibleDemo() {
  return (
    <>
      <Example title="Open, with a field" description="One region that opens and closes. Its height animates; a focused field inside keeps its whole ring." layout="column">
        <DeliveryDetails />
      </Example>

      <Example title="Closed by default" layout="column">
        <Collapsible>
          <CollapsibleTrigger>
            <span>Advanced options</span>
            <Icon name="chevron-down" size={16} style={{ color: 'var(--c-muted-foreground)' }} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Text tone="dim">Request timeout, retries and the region the job runs in.</Text>
          </CollapsibleContent>
        </Collapsible>
      </Example>

      <Example title="A button as the trigger" description="asChild makes another control the trigger." layout="column">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button preset="outline" size="sm" style={{ alignSelf: 'flex-start' }}>
              Show order notes
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Text tone="dim" style={{ paddingTop: 'var(--space-sm)' }}>
              Notes from checkout appear here.
            </Text>
          </CollapsibleContent>
        </Collapsible>
      </Example>

      <Example title="Disabled" layout="column">
        <Collapsible disabled>
          <CollapsibleTrigger>
            <span>Export settings</span>
            <Icon name="chevron-down" size={16} style={{ color: 'var(--c-muted-foreground)' }} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Text tone="dim">Not available on this plan.</Text>
          </CollapsibleContent>
        </Collapsible>
      </Example>
    </>
  )
}
