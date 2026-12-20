import { Button, Icon, ICON_NAMES, Text } from '@mrmeg/web-ui'

import { Example } from '../Example'

const SIZES = [12, 16, 20, 24, 32, 48] as const

export default function IconDemo() {
  return (
    <>
      <Example
        title="Sizes"
        description="Width and height in px; 20 by default. The kit's steps are 12, 16, 24, 32 and 48."
      >
        {SIZES.map(size => (
          <div key={size} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-xs)' }}>
            <Icon name="star" size={size} />
            <Text semantic="caption" family="mono">{size}</Text>
          </div>
        ))}
      </Example>

      <Example title="Color" description="An icon takes the color of the text around it.">
        <Text as="span" style={{ display: 'inline-flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
          <Icon name="circle-check-big" size={16} /> Default
        </Text>
        <Text as="span" tone="dim" style={{ display: 'inline-flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
          <Icon name="clock" size={16} /> Dim
        </Text>
        <Text as="span" tone="success" style={{ display: 'inline-flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
          <Icon name="check" size={16} /> Success
        </Text>
        <Text as="span" tone="destructive" style={{ display: 'inline-flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
          <Icon name="triangle-exclamation-point" size={16} /> Destructive
        </Text>
      </Example>

      <Example title="With a label" description="Beside text that says the same thing an icon is hidden from assistive tech. One that stands alone takes label.">
        <Button leftIcon="download">Download</Button>
        <Icon name="lock" label="Private" />
      </Example>

      <Example title={`Every name (${ICON_NAMES.length})`} description="The kit's builtins and the app's set, from the same glyph tables the Expo app draws from. A new name goes in client/icons.json, then bun run gen." layout="column">
        <ul
          role="list"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
            gap: 'var(--space-sm)',
          }}
        >
          {ICON_NAMES.map(name => (
            <li
              key={name}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 'var(--space-sm)',
                padding: 'var(--space-smd) var(--space-xs)',
                minWidth: 0,
              }}
            >
              <Icon name={name} size={24} />
              <Text as="span" size="xs" family="mono" tone="dim" align="center" style={{ overflowWrap: 'anywhere' }}>
                {name}
              </Text>
            </li>
          ))}
        </ul>
      </Example>
    </>
  )
}
