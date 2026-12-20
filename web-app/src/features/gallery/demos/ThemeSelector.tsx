import { useId, useState } from 'react'

import type { ThemePreference } from '@mrmeg/web-ui/ssr'
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle, Text } from '@mrmeg/web-ui'
import { ThemeSelector } from '@mrmeg/web-ui/kit/ThemeSelector'

import { Example } from '../Example'

function SettingsRow() {
  const id = useId()
  return (
    <ItemGroup title="Appearance">
      <Item>
        <ItemContent>
          <ItemTitle id={`${id}-theme`}>Theme</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ThemeSelector aria-labelledby={`${id}-theme`} />
        </ItemActions>
      </Item>
      <Item>
        <ItemContent>
          <ItemTitle>Language</ItemTitle>
        </ItemContent>
        <ItemActions>
          <ItemDescription>English</ItemDescription>
        </ItemActions>
      </Item>
    </ItemGroup>
  )
}

function Unwired() {
  const [preference, setPreference] = useState<ThemePreference>('dark')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
      <ThemeSelector aria-label="Preview theme" value={preference} onValueChange={setPreference} />
      <Text size="sm" tone="dim">
        Chosen:
        {' '}
        {preference}
      </Text>
    </div>
  )
}

export default function ThemeSelectorDemo() {
  return (
    <>
      <Example title="Compact" description="Icon-only, wired to the stored preference: choosing one repaints this page.">
        <ThemeSelector aria-label="Theme" />
      </Example>
      <Example title="With labels" description="The showLabels prop adds the text and stretches the track to its parent." layout="column">
        <div style={{ width: 'min(100%, 360px)' }}>
          <ThemeSelector aria-label="Theme, with labels" showLabels />
        </div>
      </Example>
      <Example title="In a settings row" description="The whole appearance setting in one row. The row's title names the group." layout="column">
        <SettingsRow />
      </Example>
      <Example title="Controlled" description="With value and onValueChange it stores nothing, for a preview or a form.">
        <Unwired />
      </Example>
      <Example title="Disabled">
        <ThemeSelector aria-label="Theme, disabled" disabled />
      </Example>
    </>
  )
}
