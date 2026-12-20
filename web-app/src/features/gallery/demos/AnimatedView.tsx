import { useRef, useState } from 'react'

import { Button, Skeleton, Text } from '@mrmeg/web-ui'
import { AnimatedView, type AnimationType } from '@mrmeg/web-ui/kit/AnimatedView'
import { Card, CardDescription, CardHeader, CardTitle } from '@mrmeg/web-ui/kit/Card'

import { Example } from '../Example'

const TYPES: readonly AnimationType[] = ['fade', 'fadeSlideUp', 'fadeSlideDown', 'scale']

/** A specimen of each type. They mount again on Replay, which is what makes them animate: a view drawn with the page stays still. */
function Types() {
  const [run, setRun] = useState(0)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', alignItems: 'flex-start' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
        {TYPES.map(type => (
          <div key={type} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)', alignItems: 'center' }}>
            <AnimatedView key={run} type={type} enterDuration={run === 0 ? undefined : 400}>
              <Skeleton width={72} height={72} radius="lg" style={{ animation: 'none' }} />
            </AnimatedView>
            <Text semantic="caption" family="mono">{type}</Text>
          </div>
        ))}
      </div>
      <Button preset="outline" size="sm" onClick={() => setRun(current => current + 1)}>
        Replay
      </Button>
    </div>
  )
}

/** The one moment that earns an entrance: a result arriving. */
function ResultArriving() {
  const [state, setState] = useState<'idle' | 'checking' | 'done'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)', alignItems: 'flex-start' }}>
      <Button
        size="sm"
        loading={state === 'checking'}
        onClick={() => {
          clearTimeout(timer.current)
          setState('checking')
          timer.current = setTimeout(() => setState('done'), 700)
        }}
      >
        Check availability
      </Button>
      {state === 'done' && (
        <AnimatedView type="fadeSlideUp" style={{ width: '100%', maxWidth: 360 }}>
          <Card>
            <CardHeader>
              <CardTitle>Two rooms free</CardTitle>
              <CardDescription>Sample result for May 12 to 19.</CardDescription>
            </CardHeader>
          </Card>
        </AnimatedView>
      )}
    </div>
  )
}

export default function AnimatedViewDemo() {
  return (
    <>
      <Example
        title="Static by default"
        description="This view was drawn with the page, so it starts and stays at its final state: server markup never ships hidden, and nothing moves while the page loads."
      >
        <AnimatedView type="fadeSlideUp">
          <Text>Here from the first frame.</Text>
        </AnimatedView>
      </Example>

      <Example title="Types" description="fade, fadeSlideUp and fadeSlideDown (8px), and scale (from 95%). Replay mounts them again, at 400ms so the motion is easy to see.">
        <Types />
      </Example>

      <Example title="A result arriving" description="Spend the entrance on the one moment per page that earns it, never on every section or row. Nothing animates under reduced motion." layout="column">
        <ResultArriving />
      </Example>
    </>
  )
}
