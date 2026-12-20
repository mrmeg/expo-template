import { useState } from 'react'

import { Button } from '@mrmeg/web-ui'

import { Example } from '../Example'

export default function ButtonDemo() {
  const [saving, setSaving] = useState(false)
  return (
    <>
      <Example title="Presets" description="One filled button per view. The rest are secondary, outline or ghost.">
        <Button>Save changes</Button>
        <Button preset="secondary">Duplicate</Button>
        <Button preset="outline">Cancel</Button>
        <Button preset="ghost">Skip</Button>
        <Button preset="destructive">Delete project</Button>
        <Button preset="link">Learn more</Button>
      </Example>
      <Example title="Sizes">
        <Button size="sm">Small</Button>
        <Button size="md">Medium</Button>
        <Button size="lg">Large</Button>
      </Example>
      <Example title="With an icon" description="An icon that says what the label already says is noise. Use one when it adds direction or kind.">
        <Button leftIcon="download">Download</Button>
        <Button preset="outline" rightIcon="arrow-right">Continue</Button>
      </Example>
      <Example title="Loading and disabled" description="A loading button keeps its width and blocks the press.">
        <Button
          loading={saving}
          onClick={() => {
            setSaving(true)
            setTimeout(() => setSaving(false), 1500)
          }}
        >
          Save changes
        </Button>
        <Button disabled>Save changes</Button>
        <Button preset="outline" disabled>Cancel</Button>
      </Example>
      <Example title="Full width" layout="column">
        <Button fullWidth>Create account</Button>
      </Example>
    </>
  )
}
