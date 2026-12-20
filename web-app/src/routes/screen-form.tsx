import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { FormPage } from '~/features/templates/FormPage'

export const Route = createFileRoute('/screen-form')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.templates.routes.form.title', 'web.templates.routes.form.description'),
  component: FormPage,
})
