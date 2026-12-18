import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { FormDemoPage } from '~/features/form-demo/FormDemoPage'

export const Route = createFileRoute('/form-demo')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.form-demo.title', 'web.form-demo.seoDescription'),
  component: FormDemoPage,
})
