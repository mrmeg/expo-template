import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@mrmeg/expo-ui/components/Button";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { useHydrated } from "@mrmeg/expo-ui/hooks";

import { getAuthProvider } from "@/client/features/auth/provider";
import { openSignIn } from "@/client/features/auth/signInPrompt";
import { useAuthStore } from "@/client/features/auth/stores/authStore";

import { NotificationNotice } from "./NotificationNotice";

const NotificationForm = lazy(async () => ({ default: (await import("./NotificationForm")).NotificationForm }));

/**
 * The Notifications group in Settings: what the person gets, and on a phone
 * whether it may notify at all. The system's question is asked only by the
 * button here. Without sign-in configured, or signed out, it says so and asks
 * the server nothing, and on web it does not download the form either: the form
 * brings the operations client, which Settings otherwise has no use for.
 */
export function NotificationSettings() {
  const { t } = useTranslation();
  const hydrated = useHydrated();
  const authState = useAuthStore((store) => store.state);

  // Before the provider: the browser has its keys from the build and the server
  // from its environment, so the two can differ and the first render must not ask.
  if (!hydrated) return <NotificationNotice text={t("notifications.loading")} />;
  if (getAuthProvider() === null) return <NotificationNotice text={t("notifications.notConfigured")} />;
  if (authState === "loading") return <NotificationNotice text={t("notifications.loading")} />;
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
  return (
    <Suspense fallback={<NotificationNotice text={t("notifications.loading")} />}>
      <NotificationForm />
    </Suspense>
  );
}
