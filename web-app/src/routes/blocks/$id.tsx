import { createFileRoute } from '@tanstack/react-router'

import { getAppName } from '@/client/lib/identity'
import { BLOCK_USAGE } from '@/client/showcase/docs.generated'
import { BLOCKS } from '@/client/showcase/registry'

import { BlockDetailPage } from '~/features/blocks/BlockDetailPage'

export const Route = createFileRoute('/blocks/$id')({
  head: ({ params }) => {
    const entry = BLOCKS.find(block => block.id === params.id)
    const usage = entry ? BLOCK_USAGE[entry.id] : undefined
    const title = entry ? `${entry.label} block · ${getAppName()}` : `Block · ${getAppName()}`
    const description = usage?.summary ?? entry?.description
    const meta: Array<Record<string, string>> = [{ title }]
    if (description) meta.push({ name: 'description', content: description })
    return { meta }
  },
  component: BlockDetailRoute,
})

function BlockDetailRoute() {
  const { id } = Route.useParams()
  return <BlockDetailPage id={id} />
}
