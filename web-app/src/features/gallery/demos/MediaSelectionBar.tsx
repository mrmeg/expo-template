import { useCallback, useState } from 'react'

import { useKeySelection } from '@mrmeg/expo-ui/hooks/useKeySelection'

import { Button, Text } from '~/kit'
import { MediaSelectionBar } from '~/kit/MediaSelectionBar'

import { Example } from '../Example'

const KEYS = ['a', 'b', 'c', 'd', 'e']

export default function MediaSelectionBarDemo() {
  const [keys, setKeys] = useState(KEYS)
  const selection = useKeySelection(keys)
  const { selected, remove } = selection
  const [deleting, setDeleting] = useState(false)

  const deleteSelected = useCallback(() => {
    const doomed = [...selected]
    setDeleting(true)
    // Stands in for the request: the rows go after a moment, so the spinner shows.
    setTimeout(() => {
      setKeys(current => current.filter(key => !doomed.includes(key)))
      remove(doomed)
      setDeleting(false)
    }, 800)
  }, [selected, remove])

  return (
    <>
      <Example title="Select, clear and delete" description="The checkbox is mixed while only some items are selected. Delete removes the selected letters below; nothing is stored." layout="column">
        <MediaSelectionBar
          selectedCount={selection.count}
          totalCount={keys.length}
          onToggleAll={selection.toggleAll}
          onClear={selection.clear}
          onDelete={deleteSelected}
          busy={deleting}
          deleting={deleting}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
          {keys.map(key => (
            <Button key={key} size="sm" preset={selection.isSelected(key) ? 'default' : 'outline'} aria-pressed={selection.isSelected(key)} onClick={() => selection.toggle(key)}>
              {key.toUpperCase()}
            </Button>
          ))}
          {keys.length === 0 ? <Button preset="outline" size="sm" onClick={() => setKeys(KEYS)}>Reset</Button> : null}
        </div>
      </Example>

      <Example title="Nothing to select" description="With no items the checkbox and Delete are disabled." layout="column">
        <MediaSelectionBar selectedCount={0} totalCount={0} onToggleAll={() => {}} onClear={() => {}} onDelete={() => {}} />
      </Example>
      <Text semantic="caption">Summaries, labels and the delete glyph all take props, so each language can word them its own way.</Text>
    </>
  )
}
