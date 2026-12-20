import { useCallback, useState } from 'react'

import { Button } from '@mrmeg/web-ui'
import { UploadQueue, type UploadQueueEntry } from '@mrmeg/web-ui/kit/UploadQueue'

import { Stage } from '../Stage'

const INITIAL = (): UploadQueueEntry[] => [
  { id: 'clip', fileName: 'clip.mov', kind: 'video', status: 'processing', phase: 'converting-video', progress: 0.42 },
  { id: 'beach', fileName: 'beach.heic', kind: 'image', status: 'uploading' },
  { id: 'dusk', fileName: 'dusk.jpg', kind: 'image', status: 'queued' },
  { id: 'big', fileName: 'big-scan.png', kind: 'image', status: 'failed', errorMessage: 'File is too large' },
]

export default function UploadQueueDemo() {
  const [entries, setEntries] = useState(INITIAL)
  const retry = useCallback(
    (id: string) =>
      setEntries(current =>
        current.map(entry =>
          entry.id === id ? { ...entry, status: 'queued' as const, errorMessage: undefined } : entry,
        ),
      ),
    [],
  )
  const remove = useCallback((id: string) => setEntries(current => current.filter(entry => entry.id !== id)), [])

  return (
    <Stage layout="start" minHeight={176} testID="component-detail-preview">
      {entries.length > 0
        ? (
            <UploadQueue
              entries={entries}
              onRetry={retry}
              onRemove={remove}
              kindIcons={{ image: 'image', video: 'video' }}
            />
          )
        : (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Button preset="outline" size="sm" onClick={() => setEntries(INITIAL())}>
                Reset
              </Button>
            </div>
          )}
    </Stage>
  )
}
