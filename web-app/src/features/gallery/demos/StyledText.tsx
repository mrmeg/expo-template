import { Text, type TextFamily, type TextSemantic, type TextSize, type TextTone, type TextWeight } from '@mrmeg/web-ui'

import { Example } from '../Example'

const ROLES: readonly { semantic: TextSemantic; spec: string; sample: string }[] = [
  { semantic: 'title', spec: '28 / 33.6 semibold', sample: 'Account settings' },
  { semantic: 'heading', spec: '22 / 26.4 semibold', sample: 'Notifications' },
  { semantic: 'subheading', spec: '18 / 27 medium', sample: 'Email and push' },
  { semantic: 'body', spec: '15 / 24.75 regular', sample: 'We send a summary each morning with what changed overnight.' },
  { semantic: 'label', spec: '14 / 21 medium', sample: 'Daily summary' },
  { semantic: 'caption', spec: '12 / 18, dim', sample: 'Sent at 8:00 in your time zone' },
  { semantic: 'eyebrow', spec: '13 medium, dim, sentence case', sample: 'Open orders' },
]

const SIZES: readonly { size: TextSize; px: number }[] = [
  { size: 'xs', px: 11 },
  { size: 'sm', px: 12 },
  { size: 'base', px: 14 },
  { size: 'body', px: 15 },
  { size: 'lg', px: 18 },
  { size: 'xl', px: 22 },
  { size: 'xxl', px: 28 },
  { size: 'display', px: 34 },
]

const WEIGHTS: readonly TextWeight[] = ['light', 'regular', 'medium', 'semibold', 'bold']
const TONES: readonly TextTone[] = ['default', 'dim', 'link', 'success', 'destructive']
const FAMILIES: readonly TextFamily[] = ['sans', 'serif', 'mono']

const SPECIMEN = { display: 'flex', alignItems: 'baseline', gap: 'var(--space-md)', flexWrap: 'wrap' } as const
const COLUMN = { display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' } as const
// A role's spec is too long for the label column, so it sits above its specimen.
const STACKED = { display: 'flex', flexDirection: 'column', gap: 'var(--space-xxs)' } as const

function Spec({ children }: { children: string }) {
  return (
    <Text as="span" size="xs" family="mono" tone="dim" style={{ minWidth: 168 }}>
      {children}
    </Text>
  )
}

export default function StyledTextDemo() {
  return (
    <>
      <Example
        title="Roles"
        description="semantic names a role and sets the size, the weight and the element (title is an h1, body a p). Here every specimen is a p, so the page keeps one h1."
        layout="column"
      >
        <div style={COLUMN}>
          {ROLES.map(role => (
            <div key={role.semantic} style={STACKED}>
              <Spec>{`${role.semantic}, ${role.spec}`}</Spec>
              <Text as="p" semantic={role.semantic}>
                {role.sample}
              </Text>
            </div>
          ))}
        </div>
      </Example>

      <Example title="Sizes" description="The scale beyond the roles, in rem so the browser's text size setting scales it." layout="column">
        <div style={COLUMN}>
          {SIZES.map(({ size, px }) => (
            <div key={size} style={SPECIMEN}>
              <Spec>{`${size}, ${px}px`}</Spec>
              <Text size={size}>Sample text</Text>
            </div>
          ))}
        </div>
      </Example>

      <Example title="Weights" layout="column">
        <div style={COLUMN}>
          {WEIGHTS.map(weight => (
            <div key={weight} style={SPECIMEN}>
              <Spec>{weight}</Spec>
              <Text size="lg" weight={weight}>Sample text</Text>
            </div>
          ))}
        </div>
      </Example>

      <Example title="Tones" description="dim for secondary text, link for link text; success and destructive mean status." layout="column">
        <div style={COLUMN}>
          {TONES.map(tone => (
            <div key={tone} style={SPECIMEN}>
              <Spec>{tone}</Spec>
              <Text tone={tone}>Sample text</Text>
            </div>
          ))}
        </div>
      </Example>

      <Example title="Families" description="Sans for everything, serif for display accents, mono for codes, IDs and tabular figures." layout="column">
        <div style={COLUMN}>
          {FAMILIES.map(family => (
            <div key={family} style={SPECIMEN}>
              <Spec>{family}</Spec>
              <Text size="lg" family={family}>Order 1042 ships Tuesday</Text>
            </div>
          ))}
        </div>
      </Example>

      <Example title="Truncate" description="One line, cut with an ellipsis." layout="column">
        <div style={{ maxWidth: 280 }}>
          <Text truncate>A long subject line that does not fit in the space this row gives it</Text>
        </div>
      </Example>
    </>
  )
}
