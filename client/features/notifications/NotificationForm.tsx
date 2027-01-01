import { useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { isOpError, type OutputOf } from "@mrmeg/ops";
import { opMutation, opQuery } from "@mrmeg/ops/react-query";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { notify } from "@mrmeg/expo-ui/state";

import { opsClient } from "@/client/lib/ops/client";
import { onPushChange, pushPermission, requestPushPermission, type PushPermission } from "@/client/lib/push";
import { defaultQuietHours, formatWallTime } from "@/client/logic/notifications/quietHours";
import { pushPreferences, pushSetPreference, pushSetQuietHours } from "@/core/notifications/operations";

import { NotificationNotice } from "./NotificationNotice";

/** The words for each kind in `core/notifications/kinds.ts`. One this build does not know is left out. */
const KIND_LABELS: Readonly<Record<string, string>> = {
  "task.completed": "notifications.kinds.taskCompleted",
};

const PREFERENCES_INPUT = {};
type Preferences = OutputOf<typeof pushPreferences>;

/** What a signed-in person gets, read from and saved to the server. Loaded by `NotificationSettings` only then. */
export function NotificationForm() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const options = opQuery(opsClient, pushPreferences, PREFERENCES_INPUT);
  const query = useQuery({ ...options, retry: false });

  /** Show the change at once; the returned answer puts it back. */
  const patch = async (change: (current: Preferences) => Preferences) => {
    await queryClient.cancelQueries({ queryKey: options.queryKey });
    const previous = queryClient.getQueryData<Preferences>(options.queryKey);
    if (previous) queryClient.setQueryData(options.queryKey, change(previous));
    return { previous };
  };
  const onError = (error: Error, _input: unknown, context: { previous: Preferences | undefined } | undefined) => {
    if (context?.previous) queryClient.setQueryData(options.queryKey, context.previous);
    notify.error(error.message);
  };
  const setPreference = useMutation({
    ...opMutation(opsClient, pushSetPreference),
    onMutate: ({ kind, enabled }) =>
      patch((current) => ({
        ...current,
        kinds: current.kinds.map((row) => (row.kind === kind ? { ...row, enabled } : row)),
      })),
    onError,
  });
  const setQuietHours = useMutation({
    ...opMutation(opsClient, pushSetQuietHours),
    onMutate: ({ quietHours }) => patch((current) => ({ ...current, quietHours })),
    onError,
  });

  if (!query.data) {
    if (!query.error) return <NotificationNotice text={t("notifications.loading")} />;
    if (isOpError(query.error) && query.error.code === "not_configured") {
      return <NotificationNotice text={t("notifications.notConfigured")} />;
    }
    return (
      <ItemGroup title={t("notifications.title")}>
        <Item>
          <ItemContent>
            <ItemTitle>{t("notifications.error")}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Button preset="outline" size="sm" text={t("tasks.retry")} onPress={() => void query.refetch()} />
          </ItemActions>
        </Item>
      </ItemGroup>
    );
  }

  const { kinds, quietHours } = query.data;
  const shown = quietHours ?? defaultQuietHours(Intl.DateTimeFormat().resolvedOptions().timeZone);
  return (
    <ItemGroup title={t("notifications.title")} footer={Platform.OS === "web" ? t("notifications.webFooter") : undefined}>
      {Platform.OS === "web" ? null : <DeviceRow />}
      {kinds.map(({ kind, enabled }) =>
        KIND_LABELS[kind] ? (
          <Item key={kind}>
            <ItemContent>
              <ItemTitle>{t(KIND_LABELS[kind])}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Switch
                checked={enabled}
                onCheckedChange={(checked) => setPreference.mutate({ kind, enabled: checked })}
                testID={`notifications-${kind}`}
              />
            </ItemActions>
          </Item>
        ) : null,
      )}
      <Item>
        <ItemContent>
          <ItemTitle>{t("notifications.quietHours")}</ItemTitle>
          <ItemDescription>
            {t("notifications.quietHoursDescription", {
              start: formatWallTime(shown.start, i18n.language),
              end: formatWallTime(shown.end, i18n.language),
            })}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Switch
            checked={quietHours !== null}
            onCheckedChange={(checked) => setQuietHours.mutate({ quietHours: checked ? shown : null })}
            testID="notifications-quiet-hours"
          />
        </ItemActions>
      </Item>
    </ItemGroup>
  );
}

/** Whether this phone may notify, and the one button that asks. */
function DeviceRow() {
  const { t } = useTranslation();
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let current = true;
    const read = () => {
      pushPermission().then((value) => current && setPermission(value), () => current && setPermission("unavailable"));
    };
    read();
    // The phone was registered after all, or could not be.
    const unlisten = onPushChange(read);
    // Back from the system's settings, where it may have changed.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => {
      current = false;
      unlisten();
      subscription.remove();
    };
  }, []);

  const ask = async () => {
    setAsking(true);
    try {
      setPermission(await requestPushPermission());
    } catch {
      notify.error(t("notifications.registerFailed"));
      setPermission(await pushPermission().catch(() => "unavailable" as const));
    } finally {
      setAsking(false);
    }
  };

  return (
    <Item>
      <ItemContent>
        <ItemTitle>{t("notifications.device")}</ItemTitle>
        <ItemDescription>{t(permission === null ? "notifications.loading" : `notifications.permission.${permission}`)}</ItemDescription>
      </ItemContent>
      {permission === "ask" || permission === "unregistered" ? (
        <ItemActions>
          <Button
            size="sm"
            preset={permission === "ask" ? "default" : "outline"}
            text={t(permission === "ask" ? "notifications.allow" : "notifications.tryAgain")}
            loading={asking}
            onPress={() => void ask()}
            testID="notifications-allow"
          />
        </ItemActions>
      ) : permission === "blocked" ? (
        <ItemActions>
          <Button
            preset="outline"
            size="sm"
            text={t("notifications.openSettings")}
            onPress={() => void Linking.openSettings()}
            testID="notifications-open-settings"
          />
        </ItemActions>
      ) : null}
    </Item>
  );
}
