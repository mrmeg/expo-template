import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Stack, useLoaderData } from "expo-router";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { randomUUID } from "expo-crypto";
import type { InputOf } from "@mrmeg/ops";
import { opMutation, opQueuedMutation } from "@mrmeg/ops/react-query";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Checkbox } from "@mrmeg/expo-ui/components/Checkbox";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { spacing } from "@mrmeg/expo-ui/constants";
import { notify } from "@mrmeg/expo-ui/state";

import { addSampleTasks, completeTask, createTask, removeTask, reopenTask, tasksBoard } from "@/core/tasks/operations";
import { Seo } from "@/client/components/Seo";
import { openSignIn } from "@/client/features/auth/signInPrompt";
import { track } from "@/client/lib/analytics";
import { useScreenViewed } from "@/client/lib/analytics/useScreenViewed";
import { SITE_NAME } from "@/client/lib/pageSeo";
import { opsClient } from "@/client/lib/ops/client";
import { startOfflineSync } from "@/client/features/offline/offlineStore";
import { offlineQueue, useOfflineQueue } from "@/client/features/offline/queue";
import { withWaitingWrites } from "@/client/logic/tasks/waiting";
import {
  BOARD_QUERY_KEY,
  validateTaskDraft,
  withoutTask,
  type TaskRowView,
  type TasksBoard,
  type TasksView,
} from "@/client/logic/tasks/board";

import type { tasksLoader } from "./loader";
import { useTasksBoard } from "./useTasksBoard";

/**
 * The Tasks demo: one domain built on operations end to end. Every read and
 * write is an operation in `core/tasks/operations.ts`, served by
 * `/api/ops` (`server/tasks/`); the web loader runs `tasks.board`
 * in-process. Complete offers Undo (`opsClient.undo(journalId)`). Add, complete
 * and reopen wait on the device when the server cannot be reached
 * (`client/features/offline/queue.ts`); remove fails at once.
 *
 * The loader only has a source on web (see `ServerAlphaDemoScreen`), so native
 * never calls `useLoaderData`; `Platform.OS` is constant, so the branch is
 * stable.
 */
export default function TasksScreen() {
  return Platform.OS === "web" ? <WebTasksScreen /> : <TasksBody loaded={null} />;
}

function WebTasksScreen() {
  const loaded = useLoaderData<typeof tasksLoader>();
  return <TasksBody loaded={loaded} />;
}

function TasksBody({ loaded }: { loaded: Parameters<typeof useTasksBoard>[0] }) {
  const { t } = useTranslation();
  const { view, refetch } = useTasksBoard(loaded);
  useScreenViewed("tasks");

  return (
    <Screen edges={["bottom"]} scroll scrollComponent={NativeHeaderScrollView} padded={false} contentContainerStyle={styles.content} scrollProps={{ keyboardShouldPersistTaps: "handled" }}>
      <Stack.Screen options={{ title: t("tasks.title") }} />
      <Seo title={`${t("tasks.title")} - ${SITE_NAME}`} description={t("tasks.seoDescription")} />
      <TasksState view={view} onRetry={refetch} />
    </Screen>
  );
}

function TasksState({ view, onRetry }: { view: TasksView; onRetry: () => void }) {
  const { t } = useTranslation();
  switch (view.kind) {
  case "loading":
    return (
      <View style={styles.gutter} testID="tasks-loading">
        <Skeleton height={36} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </View>
    );
  case "not_configured":
    return (
      <EmptyState
        align="leading"
        title={t("tasks.notConfiguredTitle")}
        description={t("tasks.notConfiguredDescription")}
      />
    );
  case "sign_in_unavailable":
    return (
      <EmptyState
        align="leading"
        title={t("tasks.signInUnavailableTitle")}
        description={t("tasks.signInUnavailableDescription")}
      />
    );
  case "signed_out":
    return (
      <EmptyState
        align="leading"
        title={t("tasks.signedOutTitle")}
        description={t("tasks.signedOutDescription")}
        actionLabel={t("tasks.signIn")}
        onAction={() => openSignIn(t("tasks.signedOutTitle"))}
      />
    );
  case "error":
    return (
      <EmptyState
        align="leading"
        title={t("tasks.errorTitle")}
        description={view.message}
        actionLabel={t("tasks.retry")}
        onAction={onRetry}
      />
    );
  case "board":
    return <Board board={view.board} />;
  }
}

const QUEUED_NAMES: ReadonlySet<string> = new Set([createTask.name, completeTask.name, reopenTask.name]);

/** Writes on their way to the server, drawn as done at once. */
function useWritesInFlight() {
  return useMutationState({
    filters: { status: "pending", predicate: ({ options }) => QUEUED_NAMES.has(String(options.mutationKey?.[0])) },
    select: ({ options, state }) => ({
      name: String(options.mutationKey?.[0]),
      input: state.variables,
      createdAt: new Date(state.submittedAt).toISOString(),
    }),
  });
}

function Board({ board: saved }: { board: TasksBoard }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  useEffect(startOfflineSync, []);

  const { board: withQueued, waiting } = withWaitingWrites(saved, useOfflineQueue().pending);
  const { board } = withWaitingWrites(withQueued, useWritesInFlight());

  /** Apply an optimistic change to the cached board; the returned board puts it back. */
  const patchBoard = async (change: (current: TasksBoard) => TasksBoard) => {
    await queryClient.cancelQueries({ queryKey: BOARD_QUERY_KEY });
    const previous = queryClient.getQueryData<TasksBoard>(BOARD_QUERY_KEY);
    if (previous) queryClient.setQueryData(BOARD_QUERY_KEY, change(previous));
    return { previous };
  };
  const restore = (context: { previous: TasksBoard | undefined } | undefined) => {
    if (context?.previous) queryClient.setQueryData(BOARD_QUERY_KEY, context.previous);
  };
  const refusalToast = (error: Error) => notify.error(error.message);

  /** A write that waits if it must. Once saved it goes into the cached board, since the refetch after it may fail. */
  const queued = <C extends typeof createTask | typeof completeTask | typeof reopenTask>(definition: C) => {
    const options = opQueuedMutation(offlineQueue, definition);
    return {
      ...options,
      mutationFn: async (input: InputOf<C>) => {
        const createdAt = new Date().toISOString();
        const result = await options.mutationFn(input);
        if (!result.queued) {
          queryClient.setQueryData<TasksBoard>(BOARD_QUERY_KEY, (current) => current && withWaitingWrites(current, [{ name: definition.name, input, createdAt }]).board);
        }
        return result;
      },
    };
  };

  const create = useMutation({
    ...queued(createTask),
    onSuccess: () => setDraft(""),
    onError: refusalToast,
  });

  const undo = (journalId: string) => {
    track("undo_pressed", { screen: "tasks" });
    opsClient
      .undo(journalId)
      .then(() => queryClient.invalidateQueries({ queryKey: [tasksBoard.name] }))
      .catch(refusalToast);
  };

  const complete = useMutation({
    ...queued(completeTask),
    onError: refusalToast,
    onSuccess: (result) => {
      // Waiting: the row says so, and there is nothing on the server to undo yet.
      if (result.queued) return;
      const { journalId } = result;
      notify({
        type: "success",
        title: t("tasks.completed"),
        position: "bottom",
        ...(journalId ? { action: { label: t("tasks.undo"), onPress: () => undo(journalId) } } : {}),
      });
    },
  });

  const reopen = useMutation({ ...queued(reopenTask), onError: refusalToast });

  const remove = useMutation({
    ...opMutation(opsClient, removeTask),
    onMutate: ({ id }) => patchBoard((current) => withoutTask(current, id)),
    onError: (error, _input, context) => {
      restore(context);
      refusalToast(error);
    },
  });

  const samples = useMutation({
    ...opMutation(opsClient, addSampleTasks),
    onError: refusalToast,
  });

  const submit = () => {
    const checked = validateTaskDraft(draft);
    if (!checked.ok) {
      setDraftError(checked.reason === "empty" ? t("tasks.titleRequired") : t("tasks.titleTooLong"));
      return;
    }
    setDraftError(null);
    create.mutate({ ...checked.input, id: randomUUID() });
  };

  const row = (task: TaskRowView) => (
    <Item key={task.id} testID={`task-${task.id}`}>
      <ItemContent>
        <ItemTitle>{task.title}</ItemTitle>
        {/* The controls below are disabled for this row: say why. */}
        {task.canEdit ? null : <ItemDescription>{t("tasks.notYours")}</ItemDescription>}
        {waiting.has(task.id) ? <ItemDescription>{t("offline.waitingToSend")}</ItemDescription> : null}
      </ItemContent>
      <ItemActions>
        <Checkbox
          checked={task.doneAt !== null}
          disabled={!task.canEdit}
          onCheckedChange={(checked) => (checked ? complete : reopen).mutate({ id: task.id, expectedVersion: task.version })}
        />
        <IconButton
          icon="trash"
          size="sm"
          disabled={!task.canEdit}
          accessibilityLabel={t("tasks.remove", { title: task.title })}
          onPress={() => remove.mutate({ id: task.id })}
        />
      </ItemActions>
    </Item>
  );

  const empty = board.open.count === 0 && board.done.count === 0;
  const footer = (shown: number, count: number) =>
    count > shown ? t("tasks.showing", { shown, count }) : undefined;

  return (
    <>
      <View style={[styles.gutter, styles.form]}>
        <TextInput
          label={t("tasks.newTaskLabel")}
          placeholder={t("tasks.newTaskPlaceholder")}
          value={draft}
          onChangeText={(text) => {
            setDraft(text);
            if (draftError) setDraftError(null);
          }}
          onSubmitEditing={submit}
          returnKeyType="done"
          errorText={draftError ?? undefined}
          testID="tasks-new-title"
        />
        <Button text={t("tasks.add")} onPress={submit} loading={create.isPending} fullWidth testID="tasks-add" />
      </View>

      {empty ? (
        <EmptyState
          align="leading"
          title={t("tasks.emptyTitle")}
          description={t("tasks.emptyDescription")}
          actionLabel={t("tasks.addSamples")}
          onAction={() =>
            samples.mutate({
              titles: [t("tasks.samples.first"), t("tasks.samples.second"), t("tasks.samples.third")],
            })
          }
        />
      ) : (
        <>
          <ItemGroup
            title={t("tasks.openSection", { count: board.open.count })}
            footer={board.open.count === 0 ? t("tasks.allDone") : footer(board.open.tasks.length, board.open.count)}
          >
            {board.open.tasks.map(row)}
          </ItemGroup>
          {board.done.count > 0 ? (
            <ItemGroup
              title={t("tasks.doneSection", { count: board.done.count })}
              footer={footer(board.done.tasks.length, board.done.count)}
            >
              {board.done.tasks.map(row)}
            </ItemGroup>
          ) : null}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // No horizontal padding: the rows carry the screen's inset.
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingVertical: spacing.md,
    gap: spacing.sectionSpacing,
  },
  gutter: {
    paddingHorizontal: spacing.screenPadding,
    gap: spacing.sm,
  },
  form: {
    gap: spacing.smd,
  },
});
