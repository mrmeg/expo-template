import { useCallback, useState } from 'react'

import { useKeySelection } from '@mrmeg/expo-ui/hooks/useKeySelection'

import { Button } from '@mrmeg/web-ui'
import { MediaSelectionBar } from '@mrmeg/web-ui/kit/MediaSelectionBar'

import { Stage } from '../Stage'

const KEYS = ['a', 'b', 'c', 'd', 'e']

export default function MediaSelectionBarDemo() {
  const [keys, setKeys] = useState(KEYS)
  const selection = useKeySelection(keys)
  const { selected, remove } = selection

  const deleteSelected = useCallback(() => {
    const doomed = [...selected]
    setKeys(current => current.filter(key => !doomed.includes(key)))
    remove(doomed)
  }, [selected, remove])

  return (
    <Stage layout="start" minHeight={176} testID="component-detail-preview">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
        <div style={{ width: '100%' }}>
          <MediaSelectionBar
            selectedCount={selection.count}
            totalCount={keys.length}
            onToggleAll={selection.toggleAll}
            onClear={selection.clear}
            onDelete={deleteSelected}
            deleteIcon="trash"
          />
        </div>
        {keys.length === 0 && (
          <Button
            preset="outline"
            size="sm"
            style={{ marginTop: 'var(--space-sm)' }}
            onClick={() => setKeys(KEYS)}
          >
            Reset
          </Button>
        )}
      </div>
    </Stage>
  )
}
