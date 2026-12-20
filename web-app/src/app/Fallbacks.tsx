/** What the router draws when no route matches, and when a route throws. */
import { Link, type ErrorComponentProps, useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button, EmptyState, Page } from '@mrmeg/web-ui'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <Page>
      <EmptyState
        title={t('web.notFound.title')}
        description={t('web.notFound.description')}
        action={(
          <Button asChild preset="outline">
            <Link to="/">{t('web.notFound.home')}</Link>
          </Button>
        )}
      />
    </Page>
  )
}

export function ErrorPage({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <Page>
      <EmptyState
        tone="error"
        icon="circle-exclamation-point"
        title={t('web.error.title')}
        // The message is for the developer; a visitor gets the sentence above and the way out below.
        description={__DEV__ && error instanceof Error ? error.message : t('web.error.description')}
        action={(
          <Button
            preset="outline"
            onClick={() => {
              reset()
              void router.invalidate()
            }}
          >
            {t('web.error.retry')}
          </Button>
        )}
      />
    </Page>
  )
}
