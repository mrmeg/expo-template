import { useState } from 'react'

import { Text } from '~/kit'
import { Badge } from '~/kit/Badge'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '~/kit/Card'
import { Carousel } from '~/kit/Carousel'

import { Example } from '../Example'

const SAMPLE_TRIPS = [
  { id: 'lisbon', city: 'Lisbon', dates: 'May 12 to 19', note: 'Flights and the hotel are booked.', status: 'Booked', tone: 'success' },
  { id: 'kyoto', city: 'Kyoto', dates: 'June 3 to 10', note: 'The hotel is waiting on a deposit.', status: 'Pending', tone: 'warning' },
  { id: 'oslo', city: 'Oslo', dates: 'August 21 to 25', note: 'Nothing booked yet.', status: 'Idea', tone: 'neutral' },
  { id: 'lima', city: 'Lima', dates: 'October 2 to 9', note: 'Flights are booked.', status: 'Booked', tone: 'success' },
  { id: 'cairo', city: 'Cairo', dates: 'December 1 to 6', note: 'Visa requested.', status: 'Pending', tone: 'warning' },
] as const

function TripCard({ trip }: { trip: (typeof SAMPLE_TRIPS)[number] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{trip.city}</CardTitle>
        <CardDescription>{`Sample trip, ${trip.dates}`}</CardDescription>
      </CardHeader>
      <CardContent>
        <Text size="base">{trip.note}</Text>
      </CardContent>
      <CardFooter>
        <Badge variant="tinted" tone={trip.tone}>{trip.status}</Badge>
      </CardFooter>
    </Card>
  )
}

function Tile({ label }: { label: string }) {
  return (
    <Card variant="outline">
      <CardContent>
        <Text>{label}</Text>
      </CardContent>
    </Card>
  )
}

export default function CarouselDemo() {
  const [index, setIndex] = useState(2)
  return (
    <>
      <Example
        title="Slides that snap"
        description="Sample trips. The row snaps to each slide; the buttons, the dots, a swipe and the arrow keys (with the row focused) move between them. Inside a page the row reaches the column's edges."
        layout="column"
      >
        <Carousel label="Sample trips">
          {SAMPLE_TRIPS.map(trip => <TripCard key={trip.id} trip={trip} />)}
        </Carousel>
      </Example>

      <Example title="Slide width" description="A share of the carousel's width, or px when over 1: here 0.6, then 200px with a smaller gap." layout="column">
        <Carousel label="Slides at 0.6" itemWidth={0.6}>
          {['First slide', 'Second slide', 'Third slide', 'Fourth slide'].map(label => <Tile key={label} label={label} />)}
        </Carousel>
        <Carousel label="Slides at 200px" itemWidth={200} gap={8} showDots={false}>
          {['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map(label => <Tile key={label} label={label} />)}
        </Carousel>
      </Example>

      <Example title="A fixed inset" description="contentPadding sets the inset in px, with no bleed: here 0, and no snap." layout="column">
        <Carousel label="Slides with no inset" itemWidth={0.7} gap={8} contentPadding={0} snap={false} showControls={false}>
          {['Alpha', 'Bravo', 'Charlie'].map(label => <Tile key={label} label={label} />)}
        </Carousel>
      </Example>

      <Example title="Starting on a slide" description={`initialIndex and onIndexChange. In view: slide ${index + 1}.`} layout="column">
        <Carousel label="Sample trips, from the third" initialIndex={2} onIndexChange={setIndex}>
          {SAMPLE_TRIPS.map(trip => <TripCard key={trip.id} trip={trip} />)}
        </Carousel>
      </Example>
    </>
  )
}
