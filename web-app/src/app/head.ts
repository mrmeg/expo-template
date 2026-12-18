/** A page's `<title>` and description, in the visitor's language: `head: ({ match }) => pageHead(match.context.i18n, 'tasks.title', 'tasks.seoDescription')`. */
import type { i18n as I18n } from 'i18next'

import { getAppName } from '@/client/lib/identity'

export function pageHead(i18n: I18n, titleKey: string, descriptionKey?: string) {
  const meta: Array<Record<string, string>> = [{ title: `${i18n.t(titleKey)} · ${getAppName()}` }]
  if (descriptionKey !== undefined) meta.push({ name: 'description', content: i18n.t(descriptionKey) })
  return { meta }
}
