import { createFileRoute } from '@tanstack/react-router'

import { pageHead } from '~/app/head'
import { loadTasksBoard } from '~/features/tasks/loader'
import { TasksPage } from '~/features/tasks/TasksPage'

export const Route = createFileRoute('/tasks')({
  loader: () => loadTasksBoard(),
  head: ({ match }) => pageHead(match.context.i18n, 'tasks.title', 'tasks.seoDescription'),
  component: TasksRoute,
})

function TasksRoute() {
  return <TasksPage loaded={Route.useLoaderData()} />
}
