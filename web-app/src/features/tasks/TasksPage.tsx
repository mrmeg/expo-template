/**
 * The Tasks demo: one domain built on operations end to end. Every read and
 * write is an operation in `core/tasks/operations.ts`, served by `/api/ops`
 * (`server/tasks/`). What this file adds is the DOM view: which state shows,
 * the optimistic changes and Undo are the Expo app's own logic
 * (`client/features/tasks/useTasksBoard.ts`, `client/logic/tasks/board.ts`,
 * `client/lib/ops`), imported unchanged.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useTasksBoard } from '@/client/features/tasks/useTasksBoard'
import { opsClient } from '@/client/lib/ops/client'
import { opJournaledMutation } from '@/client/lib/ops/mutations'
import {
  BOARD_QUERY_KEY,
  validateTaskDraft,
  withoutTask,
  withTaskDone,
  type TaskRowView,
  type TasksBoard,
  type TasksView,
} from '@/client/logic/tasks/board'
import { addSampleTasks, completeTask, createTask, removeTask, reopenTask, tasksBoard } from '@/core/tasks/operations'
import { opMutation } from '@mrmeg/ops/react-query'

import {
  Button,
  Checkbox,
  EmptyState,
  IconButton,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  notify,
  Page,
  PageHeader,
  Skeleton,
  TextInput,
} from '~/kit'

import type { TasksLoaderData } from './loader'
import styles from './TasksPage.module.css'

export function TasksPage({ loaded }: { loaded: TasksLoaderData }) {
  const { t } = useTranslation()
  const { view, refetch } = useTasksBoard(loaded)
  return (
    <Page>
      <PageHeader title={t('tasks.title')} />
      <TasksState view={view} onRetry={refetch} />
    </Page>
  )
}

function TasksState({ view, onRetry }: { view: TasksView; onRetry: () => void }) {
  const { t } = useTranslation()
  switch (view.kind) {
    case 'loading':
      return (
        <div className={styles.loading} data-testid="tasks-loading">
          <Skeleton height={36} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      )
    case 'not_configured':
      return <EmptyState icon="server" title={t('tasks.notConfiguredTitle')} description={t('tasks.notConfiguredDescription')} />
    case 'sign_in_unavailable':
      return <EmptyState icon="lock" title={t('tasks.signInUnavailableTitle')} description={t('tasks.signInUnavailableDescription')} />
    case 'signed_out':
      return (
        <EmptyState
          icon="log-in"
          title={t('tasks.signedOutTitle')}
          description={t('tasks.signedOutDescription')}
          action={(
            <Button asChild>
              <Link to="/profile">{t('tasks.signIn')}</Link>
            </Button>
          )}
        />
      )
    case 'error':
      return (
        <EmptyState
          tone="error"
          icon="circle-exclamation-point"
          title={t('tasks.errorTitle')}
          description={view.message}
          action={<Button preset="outline" onClick={onRetry}>{t('tasks.retry')}</Button>}
        />
      )
    case 'board':
      return <Board board={view.board} />
  }
}

function Board({ board }: { board: TasksBoard }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState<string | null>(null)

  /** Apply an optimistic change to the cached board; the returned board puts it back. */
  const patchBoard = async (change: (current: TasksBoard) => TasksBoard) => {
    await queryClient.cancelQueries({ queryKey: BOARD_QUERY_KEY })
    const previous = queryClient.getQueryData<TasksBoard>(BOARD_QUERY_KEY)
    if (previous) queryClient.setQueryData(BOARD_QUERY_KEY, change(previous))
    return { previous }
  }
  const restore = (context: { previous: TasksBoard | undefined } | undefined) => {
    if (context?.previous) queryClient.setQueryData(BOARD_QUERY_KEY, context.previous)
  }
  const refusalToast = (error: Error) => notify.error(error.message)

  const create = useMutation({
    ...opMutation(opsClient, createTask),
    onSuccess: () => setDraft(''),
    onError: refusalToast,
  })

  const undo = (journalId: string) => {
    opsClient
      .undo(journalId)
      .then(() => queryClient.invalidateQueries({ queryKey: [tasksBoard.name] }))
      .catch(refusalToast)
  }

  const complete = useMutation({
    ...opJournaledMutation(opsClient, completeTask),
    onMutate: ({ id }) => patchBoard(current => withTaskDone(current, id, new Date().toISOString())),
    onError: (error, _input, context) => {
      restore(context)
      refusalToast(error)
    },
    onSuccess: ({ journalId }) => {
      notify({
        type: 'success',
        title: t('tasks.completed'),
        ...(journalId ? { action: { label: t('tasks.undo'), onPress: () => undo(journalId) } } : {}),
      })
    },
  })

  const reopen = useMutation({
    ...opJournaledMutation(opsClient, reopenTask),
    onMutate: ({ id }) => patchBoard(current => withTaskDone(current, id, null)),
    onError: (error, _input, context) => {
      restore(context)
      refusalToast(error)
    },
  })

  const remove = useMutation({
    ...opMutation(opsClient, removeTask),
    onMutate: ({ id }) => patchBoard(current => withoutTask(current, id)),
    onError: (error, _input, context) => {
      restore(context)
      refusalToast(error)
    },
  })

  const samples = useMutation({
    ...opMutation(opsClient, addSampleTasks),
    onError: refusalToast,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const checked = validateTaskDraft(draft)
    if (!checked.ok) {
      setDraftError(checked.reason === 'empty' ? t('tasks.titleRequired') : t('tasks.titleTooLong'))
      return
    }
    setDraftError(null)
    create.mutate(checked.input)
  }

  const row = (task: TaskRowView) => (
    <Item key={task.id} data-testid={`task-${task.id}`}>
      <ItemContent>
        <ItemTitle>{task.title}</ItemTitle>
        {/* The controls beside it are disabled for this row: say why. */}
        {task.canEdit ? null : <ItemDescription>{t('tasks.notYours')}</ItemDescription>}
      </ItemContent>
      <ItemActions>
        <Checkbox
          aria-label={task.title}
          checked={task.doneAt !== null}
          disabled={!task.canEdit}
          onCheckedChange={checked => (checked ? complete : reopen).mutate({ id: task.id })}
        />
        <IconButton
          icon="trash"
          size="sm"
          disabled={!task.canEdit}
          label={t('tasks.remove', { title: task.title })}
          onClick={() => remove.mutate({ id: task.id })}
        />
      </ItemActions>
    </Item>
  )

  const empty = board.open.count === 0 && board.done.count === 0
  const footer = (shown: number, count: number) => (count > shown ? t('tasks.showing', { shown, count }) : undefined)

  return (
    <>
      <form className={styles.form} onSubmit={submit} noValidate>
        <TextInput
          label={t('tasks.newTaskLabel')}
          placeholder={t('tasks.newTaskPlaceholder')}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            if (draftError) setDraftError(null)
          }}
          enterKeyHint="done"
          errorText={draftError ?? undefined}
          data-testid="tasks-new-title"
        />
        <Button type="submit" loading={create.isPending} fullWidth data-testid="tasks-add">
          {t('tasks.add')}
        </Button>
      </form>

      {empty
        ? (
            <EmptyState
              icon="inbox"
              title={t('tasks.emptyTitle')}
              description={t('tasks.emptyDescription')}
              action={(
                <Button
                  preset="outline"
                  loading={samples.isPending}
                  onClick={() =>
                    samples.mutate({
                      titles: [t('tasks.samples.first'), t('tasks.samples.second'), t('tasks.samples.third')],
                    })}
                >
                  {t('tasks.addSamples')}
                </Button>
              )}
            />
          )
        : (
            <>
              <ItemGroup
                title={t('tasks.openSection', { count: board.open.count })}
                footer={board.open.count === 0 ? t('tasks.allDone') : footer(board.open.tasks.length, board.open.count)}
              >
                {board.open.tasks.map(row)}
              </ItemGroup>
              {board.done.count > 0
                ? (
                    <ItemGroup
                      title={t('tasks.doneSection', { count: board.done.count })}
                      footer={footer(board.done.tasks.length, board.done.count)}
                    >
                      {board.done.tasks.map(row)}
                    </ItemGroup>
                  )
                : null}
            </>
          )}
    </>
  )
}
