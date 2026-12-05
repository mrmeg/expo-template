import { useEffect, useState, useSyncExternalStore } from "react";
import { Linking, Platform, StyleSheet, View, type ViewStyle } from "react-native";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { useWebDocumentScrollLock, webFixedFill } from "@mrmeg/expo-ui/lib";
import { WebDocumentScrollOff, useWebDocumentScroll } from "@mrmeg/expo-ui/state";

import { resolveApiUrl } from "@/client/lib/api/apiOrigin";
import { isUpdateRequired, subscribeUpdateRequired } from "@/client/lib/ops/updateRequired";

/**
 * Covers the whole app with an update screen once the server refuses this app
 * version (`update_required`: below the platform's `minimum_app_version`
 * setting). The operations client's `onUpdateRequired` sets the flag
 * (`client/lib/ops/updateRequired.ts`); the link is `updateUrl` from the
 * `app.config` operation, which the server never refuses this way.
 *
 * Renders nothing until then, and imports nothing from `@mrmeg/ops`, so the
 * root layout keeps the package and zod out of the eager bundle.
 */
export function UpdateRequiredGate({ loadUrl = loadUpdateUrl }: { loadUrl?: () => Promise<string | null> }) {
  const required = useSyncExternalStore(subscribeUpdateRequired, isUpdateRequired, () => false);
  return required ? <UpdateRequiredScreen loadUrl={loadUrl} /> : null;
}

/**
 * `updateUrl` for this platform from the `app.config` operation, or null when
 * none is set or the read fails. A plain request with the client's headers
 * (`client/lib/ops/client.ts` sends the same ones), not the operations
 * client: importing it here would share `@mrmeg/ops` and zod between this
 * gate and the screens that use it, and Metro would move both into the
 * eager `__common` chunk.
 */
export async function loadUpdateUrl(): Promise<string | null> {
  try {
    const response = await fetch(resolveApiUrl("/api/ops/app.config"), {
      headers: {
        accept: "application/json",
        "X-App-Platform": Platform.OS,
        ...(Constants.expoConfig?.version ? { "X-App-Version": Constants.expoConfig.version } : {}),
      },
    });
    const body = (await response.json()) as { data?: { updateUrl?: unknown } } | null;
    const url = body?.data?.updateUrl;
    return typeof url === "string" && url ? url : null;
  } catch {
    return null;
  }
}

function UpdateRequiredScreen({ loadUrl }: { loadUrl: () => Promise<string | null> }) {
  const { t } = useTranslation();
  const [updateUrl, setUpdateUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadUrl().then((url) => {
      if (active) setUpdateUrl(url);
    });
    return () => {
      active = false;
    };
  }, [loadUrl]);

  // Under web document scrolling the app is a page taller than the window:
  // cover the window instead (fixed) and hold the page still behind it. The
  // cover paints above what renders inside #root: the shell's sticky chrome
  // and the overlay Drawer. Overlays portaled to <body> (Dialog, AlertDialog,
  // Popover, MediaViewer) and the web BottomSheet's top-layer <dialog> still
  // paint above it, since `#root { isolation: isolate }` (app/+html.tsx)
  // keeps every z-index inside #root below them.
  const documentScroll = useWebDocumentScroll();
  useWebDocumentScrollLock(documentScroll);

  return (
    <View
      style={documentScroll ? styles.documentScrollCover : StyleSheet.absoluteFill}
      accessibilityViewIsModal
      testID="update-required"
    >
      <WebDocumentScrollOff>
        <Screen edges={["top", "bottom"]} contentContainerStyle={styles.center}>
          <EmptyState
            icon="download"
            title={t("updateRequired.title")}
            description={updateUrl ? t("updateRequired.description") : t("updateRequired.descriptionNoLink")}
            actionLabel={updateUrl ? t("updateRequired.action") : undefined}
            onAction={updateUrl ? () => void Linking.openURL(updateUrl) : undefined}
          />
        </Screen>
      </WebDocumentScrollOff>
    </View>
  );
}

const styles = {
  center: {
    flex: 1,
    justifyContent: "center",
  },
  // Above the shell's sticky chrome (10, 20) and the overlay Drawer (50, 51),
  // all inside #root.
  documentScrollCover: { ...webFixedFill, zIndex: 60 },
} satisfies Record<string, ViewStyle>;
