import { useEffect, useRef, useState } from 'react'

import { Button } from '@mrmeg/web-ui'
import { Progress } from '@mrmeg/web-ui/kit/Progress'

import { Example } from '../Example'

const SAMPLE_FILES = 8

/** A pretend upload of eight sample files: the value counts files done, so it measures the work. */
function SampleUpload() {
  const [done, setDone] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  useEffect(() => () => clearInterval(timer.current), [])

  const start = () => {
    clearInterval(timer.current)
    setDone(0)
    timer.current = setInterval(() => {
      setDone((current) => {
        const next = (current ?? 0) + 1
        if (next >= SAMPLE_FILES) clearInterval(timer.current)
        return Math.min(next, SAMPLE_FILES)
      })
    }, 450)
  }

  const running = done !== null && done < SAMPLE_FILES
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', alignItems: 'flex-start' }}>
      <Progress
        label="Uploading sample files"
        value={done === null ? 0 : (done / SAMPLE_FILES) * 100}
        valueText={`${done ?? 0} of ${SAMPLE_FILES} files`}
        showValue
      />
      <Button preset="outline" size="sm" onClick={start} disabled={running}>
        {done === SAMPLE_FILES ? 'Upload again' : 'Start upload'}
      </Button>
    </div>
  )
}

export default function ProgressDemo() {
  return (
    <>
      <Example title="With a label" description="The label above the bar is its accessible name; the value is read with it." layout="column">
        <Progress label="Storage used" value={64} showValue />
      </Example>

      <Example title="Variants" description="Without a visible label, aria-label names the bar." layout="column">
        <Progress aria-label="Default, 64%" value={64} />
        <Progress aria-label="Accent, 40%" value={40} variant="accent" />
        <Progress aria-label="Destructive, 90%" value={90} variant="destructive" />
      </Example>

      <Example title="Sizes" description="4, 8 and 12px tall." layout="column">
        <Progress aria-label="Small" value={32} size="sm" />
        <Progress aria-label="Medium" value={32} size="md" />
        <Progress aria-label="Large" value={32} size="lg" />
      </Example>

      <Example title="Indeterminate" description="No value: work is under way and its size is unknown. Still, under reduced motion." layout="column">
        <Progress aria-label="Loading results" />
      </Example>

      <Example title="Measuring work" description="A value only when it measures real work. This one counts sample files; the fill moves as each lands." layout="column">
        <SampleUpload />
      </Example>
    </>
  )
}
