import { useState } from 'react'

import { IconButton, notify, Text } from '@mrmeg/web-ui'

import { Example } from '../Example'

/** A message row's actions: icon-only commands with a gap so their targets never overlap. */
function MessageActions() {
  const [starred, setStarred] = useState(false)
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-md)', width: 'min(100%, 420px)' }}>
      <Text size="base" truncate>Sample message: agenda for Thursday</Text>
      <div style={{ display: 'flex', gap: 'var(--space-smd)' }}>
        <IconButton
          icon="star"
          label={starred ? 'Unstar' : 'Star'}
          aria-pressed={starred}
          onClick={() => setStarred(value => !value)}
        />
        <IconButton icon="archive" label="Archive" onClick={() => notify.success('Sample message archived')} />
        <IconButton icon="trash" label="Delete" preset="destructive" onClick={() => notify.success('Sample message deleted')} />
      </div>
    </div>
  )
}

export default function IconButtonDemo() {
  return (
    <>
      <Example title="Presets" description="The ghost preset is the default. The label prop names the button and is its tooltip.">
        <IconButton icon="settings" label="Settings" />
        <IconButton icon="pencil" label="Edit" preset="outline" />
        <IconButton icon="copy" label="Copy" preset="secondary" />
        <IconButton icon="send" label="Send" preset="default" />
        <IconButton icon="trash" label="Delete" preset="destructive" />
      </Example>
      <Example title="Sizes" description="28, 32 and 40px. A finger always gets 44px.">
        <IconButton icon="share" label="Share, small" size="sm" preset="outline" />
        <IconButton icon="share" label="Share, medium" preset="outline" />
        <IconButton icon="share" label="Share, large" size="lg" preset="outline" />
      </Example>
      <Example title="Disabled">
        <IconButton icon="download" label="Download" disabled />
        <IconButton icon="download" label="Download" preset="outline" disabled />
        <IconButton icon="download" label="Download" preset="default" disabled />
      </Example>
      <Example title="Row actions" description="Keep a gap between neighbours so their touch targets do not overlap." layout="column">
        <MessageActions />
      </Example>
    </>
  )
}
