import { Avatar, Card, Carousel, SectionHeader, Text } from '@mrmeg/web-ui'

import styles from './TestimonialsPage.module.css'

interface Testimonial {
  quote: string
  name: string
  role: string
}

const TESTIMONIALS: Testimonial[] = [
  {
    quote: 'A short quote fits on a few lines.',
    name: 'Sample quote',
    role: 'A customer',
  },
  {
    quote: 'A longer quote wraps onto more lines, and every card in the row keeps the same height.',
    name: 'Sample quote',
    role: 'A customer',
  },
  {
    quote: 'Replace these with what your own customers have said, with their permission.',
    name: 'Sample quote',
    role: 'A customer',
  },
]

export function TestimonialsPage() {
  return (
    <div className={styles.screen} data-testid="testimonials-screen">
      <SectionHeader
        as="h1"
        title="What customers say"
        description="Sample quotes that show the layout. Replace them with real ones."
        className={styles.header}
      />

      <Carousel
        label="What customers say"
        itemWidth={0.8}
        contentPadding={16}
        showControls={false}
        className={styles.carousel}
      >
        {TESTIMONIALS.map(testimonial => (
          <Card key={testimonial.name + testimonial.quote} className={styles.card}>
            <Text semantic="body">&ldquo;{testimonial.quote}&rdquo;</Text>
            <div className={styles.authorRow}>
              <Avatar name={testimonial.name} size={40} />
              <div className={styles.authorInfo}>
                <Text as="span" size="base" weight="bold">{testimonial.name}</Text>
                <Text as="span" size="sm" tone="dim">{testimonial.role}</Text>
              </div>
            </div>
          </Card>
        ))}
      </Carousel>
    </div>
  )
}
