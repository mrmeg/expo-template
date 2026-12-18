import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { pageHead } from '~/app/head'
import { Page, PageHeader } from '~/kit'

export const Route = createFileRoute('/profile')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.nav.profile'),
  component: Placeholder,
})

function Placeholder() {
  const { t } = useTranslation()
  return (
    <Page>
      <PageHeader title={t('web.nav.profile')} />
    </Page>
  )
}
