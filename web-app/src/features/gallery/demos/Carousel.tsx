import landscape from '@/assets/media/landscape.jpg?url'
import portrait from '@/assets/media/portrait.jpg?url'
import square from '@/assets/media/square.jpg?url'
import { Text } from '@mrmeg/web-ui'
import { Card, CardContent } from '@mrmeg/web-ui/kit/Card'
import { Carousel } from '@mrmeg/web-ui/kit/Carousel'
import { Image } from '@mrmeg/web-ui/kit/Image'

import { Stage } from '../Stage'

const MEDIA_SLIDES = [
  { id: 'landscape', label: 'landscape.jpg', source: landscape, alt: 'Color bars, landscape' },
  { id: 'portrait', label: 'portrait.jpg', source: portrait, alt: 'Color bars, portrait' },
  { id: 'square', label: 'square.jpg', source: square, alt: 'Fractal pattern, square' },
] as const

export default function CarouselDemo() {
  return (
    <Stage layout="start" minHeight={0}>
      <div style={{ width: '100%' }}>
        <Carousel label="Sample media slides" itemWidth={0.7} gap={8} contentPadding={0} showDots>
          {MEDIA_SLIDES.map(slide => (
            <Card key={slide.id}>
              <CardContent style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)', paddingTop: 'var(--space-card-padding)' }}>
                <Image source={slide.source} alt={slide.alt} aspectRatio="16:9" radius="sm" />
                <Text semantic="caption">{slide.label}</Text>
              </CardContent>
            </Card>
          ))}
        </Carousel>
      </div>
    </Stage>
  )
}
