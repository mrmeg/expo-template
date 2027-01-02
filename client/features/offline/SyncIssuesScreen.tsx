import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { spacing } from "@mrmeg/expo-ui/constants";
import { notify } from "@mrmeg/expo-ui/state";
import type { FailedWrite, QueuedWrite } from "@mrmeg/ops/client";
import { opQuery } from "@mrmeg/ops/react-query";

import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import {
  describeWrite,
  editableText,
  operationKey,
  refreshedInput,
  withText,
  type WriteContext,
} from "@/client/logic/offline/writes";
import { opsClient } from "@/client/lib/ops/client";
import { BOARD_INPUT } from "@/client/logic/tasks/board";
import { tasksBoard } from "@/core/tasks/operations";
import { startOfflineSync } from "./offlineStore";
import { offlineQueue, useOfflineQueue } from "./queue";

/**
 * Changes made on this device that the server has not taken: those it refused,
 * each with its reason and what the person can do about it, then those still
 * waiting. Settings links here while there are any.
 */
export function SyncIssuesScreen() {
  const { t } = useTranslation();
  const { pending, failed } = useOfflineQueue();
  useEffect(startOfflineSync, []);
  const { data: board } = useQuery({ ...BOARD, enabled: pending.length + failed.length > 0 });
  const context: WriteContext = { board };
  const operationTitle = (name: string) => t(`offline.operations.${operationKey(name)}`);

  return (
    <Screen
      edges={["bottom"]}
      scroll
      scrollComponent={NativeHeaderScrollView}
      padded={false}
      contentContainerStyle={styles.content}
      scrollProps={{ keyboardShouldPersistTaps: "handled" }}
    >
      <Stack.Screen options={{ title: t("offline.title") }} />
      {pending.length === 0 && failed.length === 0 ? (
        <EmptyState align="leading" title={t("offline.emptyTitle")} description={t("offline.emptyDescription")} />
      ) : null}
      {failed.length > 0 ? (
        <ItemGroup title={t("offline.failedSection", { count: failed.length })}>
          {failed.map((write) => (
            <FailedRow key={write.id} write={write} title={operationTitle(write.name)} context={context} />
          ))}
        </ItemGroup>
      ) : null}
      {pending.length > 0 ? (
        <ItemGroup title={t("offline.waitingSection", { count: pending.length })} footer={t("offline.waitingFooter")}>
          {pending.map((write) => (
            <WaitingRow key={write.id} write={write} title={operationTitle(write.name)} context={context} />
          ))}
        </ItemGroup>
      ) : null}
    </Screen>
  );
}

/** What the writes are described with, and retried against. */
const BOARD = { ...opQuery(opsClient, tasksBoard, BOARD_INPUT), retry: false };

const report = (error: Error) => notify.error(error.message);

function WaitingRow({ write, title, context }: { write: QueuedWrite; title: string; context: WriteContext }) {
  const entered = describeWrite(write, context);
  return (
    <Item testID={`waiting-${write.id}`}>
      <ItemContent>
        <ItemTitle>{entered ?? title}</ItemTitle>
        {entered ? <ItemDescription>{title}</ItemDescription> : null}
      </ItemContent>
    </Item>
  );
}

function FailedRow({ write, title, context }: { write: FailedWrite; title: string; context: WriteContext }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const entered = describeWrite(write, context);
  const text = editableText(write);

  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    try {
      // The refusal may be about something newer than what is saved here.
      const board = await queryClient.fetchQuery({ ...BOARD, staleTime: 0, networkMode: "always" }).catch(() => context.board);
      const input = refreshedInput(write, { board });
      await (input === undefined ? offlineQueue.retry(write.id) : offlineQueue.edit(write.id, input));
    } catch (error) {
      report(error as Error);
    } finally {
      setRetrying(false);
    }
  };
  const save = () => {
    if (draft === null) return;
    offlineQueue.edit(write.id, withText(write, draft)).catch(report);
  };

  return (
    <Item testID={`failed-${write.id}`}>
      <ItemContent style={styles.failed}>
        <ItemTitle>{entered ?? title}</ItemTitle>
        {entered ? <ItemDescription>{title}</ItemDescription> : null}
        <ItemDescription>{write.error.message}</ItemDescription>
        {draft === null ? (
          <View style={styles.actions}>
            <Button size="sm" text={t("offline.retry")} onPress={retry} loading={retrying} />
            {text === null ? null : <Button size="sm" preset="outline" text={t("offline.edit")} onPress={() => setDraft(text)} />}
            <Button size="sm" preset="ghost" text={t("offline.discard")} onPress={() => offlineQueue.discard(write.id).catch(report)} />
          </View>
        ) : (
          <>
            <TextInput label={title} value={draft} onChangeText={setDraft} onSubmitEditing={save} autoFocus testID="offline-edit" />
            <View style={styles.actions}>
              <Button size="sm" text={t("offline.send")} onPress={save} />
              <Button size="sm" preset="ghost" text={t("offline.cancel")} onPress={() => setDraft(null)} />
            </View>
          </>
        )}
      </ItemContent>
    </Item>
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
  failed: {
    gap: spacing.xs,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
