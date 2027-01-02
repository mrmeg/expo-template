import { useTranslation } from "react-i18next";

import { Item, ItemContent, ItemDescription, ItemGroup } from "@mrmeg/expo-ui/components/Item";

/** The Notifications group with one line in it: loading, or not set up. */
export function NotificationNotice({ text }: { text: string }) {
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
