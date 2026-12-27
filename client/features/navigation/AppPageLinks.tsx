import { Platform } from "react-native";
import { useRouter } from "expo-router";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";

import { APP_PAGES, destinationHref, GALLERY_HOME, IS_GALLERY_APP } from "@/client/features/navigation/navDestinations";

/**
 * Rows to the pages that are not tabs, for the end of the last tab on iOS and
 * Android. On web the sidebar has them. Development adds the component gallery.
 */
export function AppPageLinks() {
  const router = useRouter();
  if (Platform.OS === "web") return null;

  const rows = APP_PAGES.filter((page) => !page.unlisted).map(({ name, label }) => ({
    label,
    href: destinationHref(name),
  }));
  if (__DEV__ && !IS_GALLERY_APP) rows.push({ label: "Component gallery", href: GALLERY_HOME });
  if (rows.length === 0) return null;

  return (
    <ItemGroup testID="app-page-links">
      {rows.map(({ label, href }) => (
        <Item key={href} onPress={() => router.push(href as never)}>
          <ItemContent>
            <ItemTitle>{label}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <Icon name="chevron-right" size={18} color="mutedForeground" />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}
