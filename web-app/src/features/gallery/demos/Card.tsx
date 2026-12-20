import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Button, Text } from '@mrmeg/web-ui'
import { Badge } from '@mrmeg/web-ui/kit/Badge'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@mrmeg/web-ui/kit/Card'

import { Example } from '../Example'

const GRID = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  gap: 'var(--space-md)',
} as const

const SAMPLE_PROJECTS = [
  { id: 'site', name: 'Website refresh', status: 'In review', tone: 'info' },
  { id: 'app', name: 'Mobile app', status: 'Draft', tone: 'neutral' },
  { id: 'billing', name: 'Billing move', status: 'Shipped', tone: 'success' },
] as const

export default function CardDemo() {
  const [opened, setOpened] = useState<string | null>(null)
  return (
    <>
      <Example title="Variants" description="One edge each: default is the card fill with a hairline, outline the hairline alone, ghost neither." layout="column">
        <div style={GRID}>
          <Card>
            <CardHeader>
              <CardTitle>Default</CardTitle>
              <CardDescription>The card fill and a hairline.</CardDescription>
            </CardHeader>
          </Card>
          <Card variant="outline">
            <CardHeader>
              <CardTitle>Outline</CardTitle>
              <CardDescription>A hairline on the page.</CardDescription>
            </CardHeader>
          </Card>
          <Card variant="ghost">
            <CardHeader>
              <CardTitle>Ghost</CardTitle>
              <CardDescription>No surface, only the padding.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </Example>

      <Example title="Header, content and footer" description="A single object with its own actions." layout="column">
        <div style={{ maxWidth: 420 }}>
          <Card>
            <CardHeader>
              <CardTitle>Lisbon in May</CardTitle>
              <CardDescription>Sample trip, May 12 to 19</CardDescription>
            </CardHeader>
            <CardContent>
              <Text>Flights and the hotel are booked. Two days still have no plans.</Text>
            </CardContent>
            <CardFooter>
              <Button preset="outline" size="sm">Open trip</Button>
              <Button preset="ghost" size="sm">Share</Button>
            </CardFooter>
          </Card>
        </div>
      </Example>

      <Example
        title="Pressable"
        description="A card that navigates wraps a link; one that acts is a button. Either is one control, so it holds no other."
        layout="column"
      >
        <div style={GRID}>
          <Card asChild>
            <Link to="/components/$id" params={{ id: 'StatCard' }}>
              <CardHeader>
                <CardTitle>Stat card</CardTitle>
                <CardDescription>A link: opens the stat card page.</CardDescription>
              </CardHeader>
            </Link>
          </Card>
          <Card onClick={() => setOpened('Weekly report')}>
            <CardHeader>
              <CardTitle>Weekly report</CardTitle>
              <CardDescription>{opened === null ? 'A button: press it.' : `Pressed: ${opened}`}</CardDescription>
            </CardHeader>
          </Card>
          <Card onClick={() => undefined} disabled>
            <CardHeader>
              <CardTitle>Archived report</CardTitle>
              <CardDescription>Disabled.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </Example>

      <Example title="In a collection" description="Sample projects. Cards are for items like these, not for a section or a group of rows." layout="column">
        <div style={GRID}>
          {SAMPLE_PROJECTS.map(project => (
            <Card key={project.id} onClick={() => setOpened(project.name)}>
              <CardHeader>
                <CardTitle>{project.name}</CardTitle>
                <CardDescription>Sample project</CardDescription>
              </CardHeader>
              <CardFooter>
                <Badge variant="tinted" tone={project.tone}>{project.status}</Badge>
              </CardFooter>
            </Card>
          ))}
        </div>
      </Example>
    </>
  )
}
