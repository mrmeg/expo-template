import { Button, Separator, Text } from '@mrmeg/web-ui'

import { Example } from '../Example'

export default function SeparatorDemo() {
  return (
    <>
      <Example title="Horizontal" description="A hairline in the border color. Decorative by default: headings and lists carry the structure." layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <Text>Signed in on this browser.</Text>
          <Separator />
          <Text tone="dim">Sign out to remove your session from it.</Text>
        </div>
      </Example>

      <Example title="Vertical" description="Between items in a row; it stretches to the row's height.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-smd)', minHeight: 32 }}>
          <Button preset="ghost" size="sm">Edit</Button>
          <Separator orientation="vertical" />
          <Button preset="ghost" size="sm">Duplicate</Button>
          <Separator orientation="vertical" />
          <Button preset="ghost" size="sm">Archive</Button>
        </div>
      </Example>

      <Example title="Semantic" description="semantic exposes it as a separator to assistive tech, for a break the content does not already make." layout="column">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <Text>Notes from the first draft.</Text>
          <Separator semantic />
          <Text>Notes from the second draft.</Text>
        </div>
      </Example>
    </>
  )
}
