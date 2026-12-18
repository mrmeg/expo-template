import { useCallback, useState } from 'react'

import landscape from '@/assets/media/landscape.jpg?url'
import { Button } from '~/kit'
import { UploadQueue, type UploadQueueEntry } from '~/kit/UploadQueue'

import { Example } from '../Example'

/** A video converting at 42%, an upload with no known progress, a file waiting, and a failure. Nothing is uploaded. */
const INITIAL = (): UploadQueueEntry[] => [
  { id: 'clip', fileName: 'landscape.mp4', kind: 'video', status: 'processing', phase: 'converting-video', progress: 0.42 },
  { id: 'bars', fileName: 'landscape.jpg', kind: 'image', status: 'uploading', previewUri: landscape },
  { id: 'square', fileName: 'square.jpg', kind: 'image', status: 'queued' },
  { id: 'big', fileName: 'big-scan.png', kind: 'image', status: 'failed', errorMessage: 'File is too large' },
  { id: 'done', fileName: 'portrait.jpg', kind: 'image', status: 'done' },
]

export default function UploadQueueDemo() {
  const [entries, setEntries] = useState(INITIAL)
  const retry = useCallback(
    (id: string) => setEntries(current => current.map(entry => (entry.id === id ? { ...entry, status: 'queued' as const, errorMessage: undefined } : entry))),
    [],
  )
  const remove = useCallback((id: string) => setEntries(current => current.filter(entry => entry.id !== id)), [])
  const clearFinished = useCallback(() => setEntries(current => current.filter(entry => entry.status !== 'done' && entry.status !== 'failed')), [])

  return (
    <>
      <Example title="A queue in flight" description="Retry puts a failed file back in the queue and remove drops a row. Sample rows: nothing is uploaded." layout="column">
        {entries.length > 0
          ? (
              <UploadQueue
                title="Uploads"
                entries={entries}
                onRetry={retry}
                onRemove={remove}
                onClearFinished={clearFinished}
                kindIcons={{ image: 'image', video: 'video' }}
              />
            )
          : <div><Button preset="outline" size="sm" onClick={() => setEntries(INITIAL())}>Reset</Button></div>}
      </Example>

      <Example title="A long pick" description="maxVisible draws the first rows and sums up the rest." layout="column">
        <UploadQueue
          entries={INITIAL()}
          maxVisible={2}
          kindIcons={{ image: 'image', video: 'video' }}
        />
      </Example>
    </>
  )
}
