import { useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { isOpError, type OutputOf } from "@mrmeg/ops";
import { opMutation, opQuery } from "@mrmeg/ops/react-query";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { Switch } from "@mrmeg/expo-ui/components/Switch";
import { useHydrated } from "@mrmeg/expo-ui/hooks";
import { notify } from "@mrmeg/expo-ui/state";

import { getAuthProvider } from "@/client/features/auth/provider";
import { openSignIn } from "@/client/features/auth/signInPrompt";
import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { opsClient } from "@/client/lib/ops/client";
import { pushPermission, requestPushPermission, type PushPermission } from "@/client/lib/push";
import { defaultQuietHours, formatWallTime } from "@/client/logic/notifications/quietHours";
import { pushPreferences, pushSetPreference, pushSetQuietHours } from "@/core/notifications/operations";

/** The words for each kind in `core/notifications/kinds.ts`. One this build does not know is left out. */
const KIND_LABELS: Readonly<Record<string, string>> = {
  "task.completed": "notifications.kinds.taskCompleted",
};

const PREFERENCES_INPUT = {};
type Preferences = OutputOf<typeof pushPreferences>;

/**
 * The Notifications group in Settings: what the person gets, and on a phone
 * whether it may notify at all. The system's question is asked only by the
 * button here. Without sign-in configured, or signed out, it says so and asks
 * the server nothing.
 */
export function NotificationSettings() {
  const { t } = useTranslation();
  const hydrated = useHydrated();
  const authState = useAuthStore((store) => store.state);

  if (getAuthProvider() === null) return <Notice text={t("notifications.notConfigured")} />;
  if (!hydrated || authState === "loading") return <Notice text={t("notifications.loading")} />;
  if (authState !== "authenticated") {
    return (
      <ItemGroup title={t("notifications.title")}>
        <Item>
          <ItemContent>
            <ItemTitle>{t("notifications.signedOut")}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Button
              preset="outline"
              size="sm"
              text={t("tasks.signIn")}
              onPress={() => openSignIn(t("notifications.signedOut"))}
              testID="notifications-sign-in"
            />
          </ItemActions>
        </Item>
      </ItemGroup>
    );
  }
  return <SignedInSettings />;
}

function Notice({ text }: { text: string }) {
  const { t } = useTranslation();
  return (
    <ItemGroup title={t("notifications.title")}>
      <Item testID="notifications-notice">
        <ItemContent>
          <ItemDescription>{text}</ItemDescription>
        </ItemContent>
      </Item>
    </ItemGroup>
  );
}

function SignedInSettings() {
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
    if (!query.error) return <Notice text={t("notifications.loading")} />;
    if (isOpError(query.error) && query.error.code === "not_configured") {
      return <Notice text={t("notifications.notConfigured")} />;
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
    // Back from the system's settings, where it may have changed.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") read();
    });
    return () => {
      current = false;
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

  if (permission === null) return null;
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{t("notifications.device")}</ItemTitle>
        <ItemDescription>{t(`notifications.permission.${permission}`)}</ItemDescription>
      </ItemContent>
      {permission === "ask" ? (
        <ItemActions>
          <Button size="sm" text={t("notifications.allow")} loading={asking} onPress={() => void ask()} testID="notifications-allow" />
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
