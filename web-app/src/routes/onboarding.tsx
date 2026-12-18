import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { OnboardingPage } from '~/features/onboarding/OnboardingPage'

export const Route = createFileRoute('/onboarding')({
  head: ({ match }) => pageHead(match.context.i18n, 'web.onboarding.title', 'web.onboarding.seoDescription'),
  component: OnboardingPage,
})
