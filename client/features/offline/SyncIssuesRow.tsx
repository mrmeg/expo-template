import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";

import { useOfflineStatus } from "./offlineStore";

/** The settings row to the changes that are not on the server. Nothing while there are none. */
export function SyncIssuesRow() {
  const { t } = useTranslation();
  const waiting = useOfflineStatus((status) => status.waiting);
  const failed = useOfflineStatus((status) => status.failed);
  if (waiting + failed === 0) return null;
  return (
    <ItemGroup>
      <Item onPress={() => router.push("/sync-issues")} testID="settings-sync-issues">
        <ItemContent>
          <ItemTitle>{failed > 0 ? t("offline.title") : t("offline.waitingToSend")}</ItemTitle>
          <ItemDescription>
            {[failed > 0 ? t("offline.failedCount", { count: failed }) : null, waiting > 0 ? t("offline.waitingCount", { count: waiting }) : null]
              .filter(Boolean)
              .join(", ")}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Icon name="chevron-right" size={18} color="mutedForeground" decorative />
        </ItemActions>
      </Item>
    </ItemGroup>
  );
}
