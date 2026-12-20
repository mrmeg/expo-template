import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { TestimonialsPage } from '~/features/templates/TestimonialsPage'

export const Route = createFileRoute('/screen-testimonials')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.testimonials.title', 'web.templates.routes.testimonials.description'),
  component: TestimonialsPage,
})
